"""🧾 Receipt photos (step 8 part 2, §6c): the AI reads them, the photo is kept with the expense (proof for taxes)."""
from types import SimpleNamespace as NS

import pytest

import ai
import database
from tests.test_api import api, client_as, fake, OTHER  # noqa: F401  (pytest fixtures)
from tests.test_ai import FakeResponses

JPEG_BYTES = bytes.fromhex("ffd8ff") + b"fake-jpeg"
JPEG = ("r.jpg", JPEG_BYTES, "image/jpeg")


def fake_reader(monkeypatch, **answer):
    base = dict(readable=True, store="Home Depot", date="2026-11-18", amount=86.43, category="Materials",
                description="Плитка и затирка")
    fake_ai = FakeResponses(answer=ai.AiReceipt(**{**base, **answer}))
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake_ai))
    return fake_ai


def test_a_receipt_photo_is_read_for_the_user_to_check(api, monkeypatch):
    fake_ai = fake_reader(monkeypatch)
    api.patch("/api/settings", json={"app_language": "ru", "trade": "Handyman / repair"})
    r = api.post("/api/ai/receipt", files={"photo": JPEG})
    assert r.status_code == 200, r.text
    assert r.json() == {"store": "Home Depot", "date": "2026-11-18", "amount": 86.43, "category": "Materials",
                        "description": "Плитка и затирка"}
    call = fake_ai.calls[0]
    assert "Russian" in call["instructions"] and "Handyman" in call["instructions"] and "2026-11-19" in call["instructions"]
    picture = call["input"][0]["content"][1]
    assert picture["type"] == "input_image" and picture["image_url"].startswith("data:image/jpeg;base64,")


def test_the_answer_is_kept_within_limits(api, monkeypatch):
    fake_reader(monkeypatch, date="2027-05-01", amount=-5, category="Snacks", store="  Shell  ")
    r = api.post("/api/ai/receipt", files={"photo": JPEG}).json()
    assert (r["date"], r["amount"], r["category"], r["store"]) == ("", 0, "Other", "Shell")   # no future date
    assert ai.clean_receipt({"date": "11/18/2026", "amount": "abc"}, "2026-11-19")["date"] == ""
    assert ai.clean_receipt({"amount": "abc"}, "2026-11-19")["amount"] == 0


def test_unreadable_photos_and_bad_files_are_said_plainly(api, monkeypatch):
    fake_reader(monkeypatch, readable=False)
    r = api.post("/api/ai/receipt", files={"photo": JPEG})
    assert r.status_code == 503 and "clearer photo" in r.json()["detail"]
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=FakeResponses(error=RuntimeError("down"))))
    assert api.post("/api/ai/receipt", files={"photo": JPEG}).status_code == 503
    assert api.post("/api/ai/receipt", files={"photo": ("a.doc", b"x", "application/msword")}).status_code == 415
    assert api.post("/api/expense-categories").status_code == 405
    assert api.post("/api/ai/receipt", files={"photo": ("a.jpg", b"", "image/jpeg")}).status_code == 400
    monkeypatch.setattr(ai, "MAX_RECEIPT_BYTES", 3)
    assert api.post("/api/ai/receipt", files={"photo": JPEG}).status_code == 413
    with pytest.raises(ai.AiUnavailable):
        ai.read_receipt(b"", "image/jpeg", "2026-11-19")


def test_the_photo_is_kept_with_the_expense_replaced_and_removed(api, fake):
    eid = api.post("/api/expenses", json={"store": "Home Depot", "amount": 86.43, "category": "Materials"}).json()["id"]
    assert api.get(f"/api/expenses/{eid}/photo").status_code == 404                 # no photo yet
    row = api.post(f"/api/expenses/{eid}/photo", files={"photo": JPEG}).json()
    first = row["photo_url"]
    assert first.split("/")[0] == row["owner_id"]                                # always in the owner's folder
    got = api.get(f"/api/expenses/{eid}/photo")
    assert got.status_code == 200 and got.content == JPEG_BYTES and got.headers["content-type"] == "image/jpeg"
    second = api.post(f"/api/expenses/{eid}/photo", files={"photo": ("r.png", b"png", "image/png")}).json()["photo_url"]
    assert second.endswith(".png") and first not in fake.photos                    # the old photo is gone
    assert api.get(f"/api/expenses/{eid}").json()["store"] == "Home Depot"
    assert api.delete(f"/api/expenses/{eid}").status_code == 204
    assert fake.photos == {}                                                       # deleted with the expense


def test_never_another_users_photo(api):
    eid = api.post("/api/expenses", json={"amount": 5}).json()["id"]
    api.post(f"/api/expenses/{eid}/photo", files={"photo": JPEG})
    assert client_as(OTHER).get(f"/api/expenses/{eid}/photo").status_code == 404


def test_the_photo_cannot_be_set_by_hand_and_categories_are_listed(api):
    eid = api.post("/api/expenses", json={"amount": 5, "photo_url": "someone/else.jpg"}).json()["id"]
    assert not api.get(f"/api/expenses/{eid}").json().get("photo_url")
    assert api.get("/api/expense-categories").json()[0] == "Materials"


def test_storage_paths_always_belong_to_the_owner():
    with pytest.raises(RuntimeError):
        database._own_path("me", "other/r.jpg")
    with pytest.raises(RuntimeError):
        database._own_path("", "/r.jpg")
    assert database._own_path("me", "me/r.jpg") == "me/r.jpg"


def test_a_photo_without_a_type_goes_by_its_file_name(api, monkeypatch):
    fake_reader(monkeypatch)
    assert api.post("/api/ai/receipt", files={"photo": ("IMG_1.JPG", b"x", "application/octet-stream")}).status_code == 200
    assert api.post("/api/ai/receipt", files={"photo": ("notes.txt", b"x", "application/octet-stream")}).status_code == 415


def test_the_real_format_is_read_from_the_file_itself(api, monkeypatch):
    """The iPhone may label a HEIC photo as JPEG; the AI then fails with "unsupported image format" (2026-11-20)."""
    fake_ai = fake_reader(monkeypatch)
    png = bytes.fromhex("89504e470d0a1a0a") + b"rest"
    assert api.post("/api/ai/receipt", files={"photo": ("r.jpg", png, "image/jpeg")}).status_code == 200
    assert fake_ai.calls[-1]["input"][0]["content"][1]["image_url"].startswith("data:image/png;base64,")
    heic = bytes.fromhex("00000018") + b"ftypheic" + bytes(4)
    r = api.post("/api/ai/receipt", files={"photo": ("r.jpg", heic, "image/jpeg")})
    assert r.status_code == 415 and "HEIC" in r.json()["detail"]
    webp = b"RIFF" + bytes(4) + b"WEBPrest"
    assert api.post("/api/ai/receipt", files={"photo": ("r.webp", webp, "image/webp")}).status_code == 200


def test_a_pdf_receipt_is_read_as_a_file_and_kept(api, monkeypatch):
    """Owner: any common format, e.g. a PDF receipt from an email."""
    fake_ai = fake_reader(monkeypatch)
    pdf = ("receipt.pdf", b"%PDF-1.7 fake", "application/octet-stream")
    assert api.post("/api/ai/receipt", files={"photo": pdf}).status_code == 200
    part = fake_ai.calls[-1]["input"][0]["content"][1]
    assert part["type"] == "input_file" and part["file_data"].startswith("data:application/pdf;base64,")
    eid = api.post("/api/expenses", json={"amount": 20}).json()["id"]
    path = api.post(f"/api/expenses/{eid}/photo", files={"photo": pdf}).json()["photo_url"]
    assert path.endswith(".pdf")
    got = api.get(f"/api/expenses/{eid}/photo")
    assert got.headers["content-type"] == "application/pdf" and got.content == b"%PDF-1.7 fake"



def test_a_receipt_from_the_materials_window_becomes_one_expense_with_its_store_and_date(api):
    """Step 8 part 3: Create with a receipt photo -> one expense (store, receipt date), ids back for the photo."""
    from tests.test_api import new_client, new_invoice
    cid = new_client(api)["id"]
    inv = new_invoice(api, cid, expenses=[{"description": "Hinges, paint", "amount": 86.43, "add_to_invoice": False,
                                           "store": "Home Depot", "date": "2026-11-17"}])
    assert len(inv["expense_ids"]) == 1
    e = api.get(f"/api/expenses/{inv['expense_ids'][0]}").json()
    assert (e["store"], e["date"], e["amount"], e["item_id"], e["client_id"]) == ("Home Depot", "2026-11-17", 86.43, inv["id"], cid)
    row = api.post(f"/api/expenses/{e['id']}/photo", files={"photo": JPEG}).json()
    assert row["photo_url"]
    plain = new_invoice(api, cid, expenses=[{"description": "Tile", "amount": 20, "add_to_invoice": False}])
    assert api.get(f"/api/expenses/{plain['expense_ids'][0]}").json()["date"] == "2026-11-19"   # no receipt date: the invoice date


def test_the_same_receipt_twice_is_noticed(api):
    """Counted once: the same amount within 3 days looks like the same receipt."""
    from tests.test_api import new_client, new_invoice
    cid = new_client(api)["id"]
    inv = new_invoice(api, cid, expenses=[{"description": "Paint", "amount": 86.43, "add_to_invoice": False, "store": "Home Depot"}])
    same = api.get("/api/expenses/similar", params={"amount": 86.43, "date": "2026-11-21"}).json()
    assert [(x["store"], x["client_name"], x["invoice_number"]) for x in same] == [("Home Depot", "Ann Lee", inv["number"])]
    assert api.get("/api/expenses/similar", params={"amount": 86.43, "date": "2026-11-25"}).json() == []   # 6 days later
    assert api.get("/api/expenses/similar", params={"amount": 86.44, "date": "2026-11-19"}).json() == []   # another amount
    assert api.get("/api/expenses/similar", params={"amount": 5, "date": "bad"}).status_code == 422
    assert client_as(OTHER).get("/api/expenses/similar", params={"amount": 86.43, "date": "2026-11-19"}).json() == []
    import main
    assert main.looks_same({"amount": 1, "date": "nope"}, 1, "2026-11-19") is False
