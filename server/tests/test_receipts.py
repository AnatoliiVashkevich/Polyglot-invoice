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
    base = dict(readable=True, store="Home Depot", date_printed="11/18/26", date="2026-11-18", amount=86.43,
                category="Materials", items_printed=["1001 TILE 12X12 60.00", "1002 GROUT 20.00"],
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
    assert "Russian" in call["instructions"] and "Handyman" in call["instructions"] and "2026-12-08" in call["instructions"]
    picture = call["input"][0]["content"][1]
    assert picture["type"] == "input_image" and picture["image_url"].startswith("data:image/jpeg;base64,")


def test_the_answer_is_kept_within_limits(api, monkeypatch):
    fake_reader(monkeypatch, date_printed="05/01/27", date="2027-05-01", amount=-5, category="Snacks", store="  Shell  ")
    r = api.post("/api/ai/receipt", files={"photo": JPEG}).json()
    assert (r["date"], r["amount"], r["category"], r["store"]) == ("", 0, "Other", "Shell")   # no future date
    assert ai.clean_receipt({"date": "11/18/2026", "amount": "abc"}, "2026-11-19")["date"] == ""
    assert ai.clean_receipt({"amount": "abc"}, "2026-11-19")["amount"] == 0


def test_the_date_is_read_as_printed_the_us_way():
    """Owner, 2026-12-12: "что-то он дата у нас определяет криво" — his Lowe's receipt of 12/11/26 came back as Nov 26,
    2026 and as Dec 11, 2025. The AI copies the date as printed; the server reads it: month/day/year, the year last."""
    for printed in ("12/11/26", "12-11-26", "12.11.26", "12/11/2026", "2026-12-11", "Dec 11, 2026", "DECEMBER 11 2026",
                    "11-DEC-26", "11 Dec 2026", "12/11/26 15:13:43"):
        assert ai.printed_date(printed) == "2026-12-11", printed
    assert ai.printed_date("31/12/26") == "2026-12-31"   # a first number above 12 can only be the day
    for nothing in ("", None, "12/11", "13/13/26", "02/30/26", "TOTAL 302.57"):
        assert ai.printed_date(nothing) == "", nothing
    today = "2026-12-12"
    # the date as printed wins over the AI's own reading of it
    assert ai.clean_receipt({"date_printed": "12/11/26", "date": "2025-12-11"}, today)["date"] == "2026-12-11"
    assert ai.clean_receipt({"date_printed": "12/11/26", "date": "2026-11-26"}, today)["date"] == "2026-12-11"
    # printed, but after today: nothing (the user picks the day), not the AI's guess
    assert ai.clean_receipt({"date_printed": "12/26/26", "date": "2025-12-26"}, today)["date"] == ""
    # no date printed (or not a full one): the AI's own, when it is a real past day
    assert ai.clean_receipt({"date_printed": "", "date": "2026-12-01"}, today)["date"] == "2026-12-01"
    assert ai.clean_receipt({"date_printed": "12/01", "date": "2026-12-01"}, today)["date"] == "2026-12-01"
    # the AI is told to copy the date as it is, and how a US date reads
    assert "date_printed" in ai.RECEIPT_RULES and '"12/11/26" = 2026-12-11' in ai.RECEIPT_RULES


def test_what_was_bought_is_named_from_the_lines_by_the_bigger_model(api, monkeypatch):
    """Owner, 2026-12-13: "По-моему он напортачил с описанием" — the long Lowe's receipt came back as "Assorted
    building supplies, screws, countersinks, grilles, hardware". The AI now copies the item lines first, then names the
    main things from them, and receipts go to the bigger model (the mini one misread the small print)."""
    fake_ai = fake_reader(monkeypatch)
    r = api.post("/api/ai/receipt", files={"photo": JPEG})
    assert r.status_code == 200 and "items_printed" not in r.json()        # the copied lines are not kept
    assert fake_ai.calls[0]["model"] == ai.RECEIPT_MODEL
    fields = list(ai.AiReceipt.model_fields)
    assert fields.index("items_printed") < fields.index("description")     # the lines are written first
    for words in ("items_printed: each item line as printed", "spend first", "all kinds of screws",
                  "Name only what is on the receipt", '"assorted"'):
        assert words in ai.RECEIPT_RULES, words


def test_the_usual_model_reads_it_when_the_bigger_one_fails(api, monkeypatch):
    """The bigger model may be down, or not open to the server's key: the receipt is still read (by the usual one)."""
    answer = FakeResponses(answer=ai.AiReceipt(readable=True, store="Shell", date_printed="12/01/26", date="2026-12-01",
                                               amount=40, category="Gas and vehicle", items_printed=[],
                                               description="Gas"))
    calls = []

    def parse(**kw):
        calls.append(kw["model"])
        if kw["model"] == ai.RECEIPT_MODEL:
            raise RuntimeError("model not found")
        return answer.parse(**kw)

    monkeypatch.setattr(ai, "_client", lambda: NS(responses=NS(parse=parse)))
    r = api.post("/api/ai/receipt", files={"photo": JPEG})
    assert r.status_code == 200 and r.json()["store"] == "Shell"
    assert calls == [ai.RECEIPT_MODEL, ai.TEXT_MODEL]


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
