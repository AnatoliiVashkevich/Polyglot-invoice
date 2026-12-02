"""The owner's signature (2026-12-02): drawn in the app, saved in Settings, printed on invoices and estimates."""
import base64
from io import BytesIO

from PIL import Image as PILImage
from pypdf import PdfReader

from invoice_pdf import build_pdf
from tests.test_api import api, fake  # noqa: F401  (pytest fixtures)
from tests.test_pdf import ITEM


def png_data_url(w=300, h=100) -> str:
    buf = BytesIO()
    PILImage.new("RGBA", (w, h), (0, 0, 0, 0)).save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def text(pdf: bytes) -> str:
    return "\n".join(p.extract_text() for p in PdfReader(BytesIO(pdf)).pages)


def test_the_signature_is_printed_with_the_name_in_the_document_language():
    biz = {"name": "Fix-It Pro", "signature": png_data_url()}
    assert "SIGNATURE · Fix-It Pro" in text(build_pdf(ITEM, {}, biz, "en"))
    assert "ПОДПИСЬ · Fix-It Pro" in text(build_pdf({**ITEM, "kind": "estimate", "number": "EST-0001"}, {}, biz, "ru"))
    assert "SIGNATURE" not in text(build_pdf(ITEM, {}, {"name": "Fix-It Pro"}, "en"))   # none drawn: no line
    assert "SIGNATURE" not in text(build_pdf(ITEM, {}, {"signature": "data:image/png;base64,broken"}, "en"))


def test_settings_keep_a_picture_only_and_it_can_be_removed(api):
    pic = png_data_url()
    assert api.patch("/api/settings", json={"signature": pic}).json()["signature"] == pic
    assert api.patch("/api/settings", json={"signature": "<script>"}).status_code == 422
    assert api.patch("/api/settings", json={"signature": ""}).json()["signature"] == ""


def new_estimate(api):
    from tests.test_api import new_client
    c = new_client(api)
    r = api.post("/api/items", json={"kind": "estimate", "client_id": c["id"], "date": "2026-12-02",
                                     "lines": [{"text": "Install door", "qty": 1, "price": 300, "kind": "work"}]})
    assert r.status_code in (200, 201), r.text
    return r.json()


def test_the_client_signs_an_estimate_and_it_shows_on_its_pdf(api):
    est = new_estimate(api)
    signed = api.post(f"/api/items/{est['id']}/client-signature", json={"name": "Ann Lee", "signature": png_data_url()}).json()
    assert signed["client_signed_name"] == "Ann Lee" and signed["client_signed_at"] and signed["status"] == "sent"
    pdf = build_pdf(signed, {}, {}, "en")
    assert "APPROVED BY THE CLIENT · Ann Lee" in text(pdf)
    assert api.post(f"/api/items/{est['id']}/client-signature", json={"name": "", "signature": png_data_url()}).status_code == 422
    assert api.post(f"/api/items/{est['id']}/client-signature", json={"name": "Ann", "signature": "x"}).status_code == 422


def test_changing_the_prices_removes_the_signature_but_other_changes_keep_it(api):
    est = new_estimate(api)
    api.post(f"/api/items/{est['id']}/client-signature", json={"name": "Ann Lee", "signature": png_data_url()})
    kept = api.patch(f"/api/items/{est['id']}", json={"date": "2026-12-03"}).json()
    assert kept["client_signature"]   # the date is not what the client signed for
    same_lines = api.patch(f"/api/items/{est['id']}", json={"lines": kept["lines"]}).json()
    assert same_lines["client_signature"]   # saved again unchanged: still signed
    changed = api.patch(f"/api/items/{est['id']}", json={"lines": [{"text": "Install door", "qty": 1, "price": 350, "kind": "work"}]}).json()
    assert changed["client_signature"] == "" and changed["client_signed_name"] == ""
    assert "APPROVED BY THE CLIENT" not in text(build_pdf(changed, {}, {}, "en"))


def test_only_an_estimate_is_signed_and_the_signature_can_be_removed(api):
    from tests.test_api import new_client, new_invoice
    inv = new_invoice(api, new_client(api, "Bob")["id"])
    assert api.post(f"/api/items/{inv['id']}/client-signature", json={"name": "Bob", "signature": png_data_url()}).status_code == 400
    est = new_estimate(api)
    api.post(f"/api/items/{est['id']}/client-signature", json={"name": "Ann Lee", "signature": png_data_url()})
    assert api.delete(f"/api/items/{est['id']}/client-signature").json()["client_signature"] == ""


def test_an_unsent_invoice_can_be_marked_paid_right_away(api):
    """Owner, 2026-12-03: a client who doesn't need the invoice — no sending to oneself to mark it paid."""
    from tests.test_api import new_client, new_invoice
    inv = new_invoice(api, new_client(api, "Cash Client")["id"])
    assert inv["status"] == "created"
    paid = api.patch(f"/api/items/{inv['id']}", json={"status": "paid", "payment_method": "Cash", "paid_date": "2026-12-01"})
    assert paid.status_code == 200, paid.text
    assert paid.json()["status"] == "paid" and paid.json()["paid_date"] == "2026-12-01"


def test_a_task_keeps_which_work_was_not_done(api):
    """Owner, 2026-12-03: finishing a task with a checklist — the line not done keeps done: False."""
    from tests.test_api import new_client
    c = new_client(api, "Checklist")
    task = api.post("/api/items", json={"kind": "task", "client_id": c["id"], "date": "2026-12-03", "title": "Bathroom",
                                        "lines": [{"text": "Tile", "qty": 1, "price": 800}, {"text": "Vanity", "qty": 1, "price": 300}]}).json()
    done = api.patch(f"/api/items/{task['id']}", json={"status": "done", "lines": [
        {"text": "Tile", "qty": 1, "price": 800}, {"text": "Vanity", "qty": 1, "price": 300, "done": False}]}).json()
    assert done["status"] == "done"
    assert [line.get("done") for line in done["lines"]] == [None, False]


def test_task_money_without_an_invoice_is_counted_once(api):
    """Owner, 2026-12-03: finished without an invoice -> a quiet paid invoice linked to the task, or an existing one linked."""
    from tests.test_api import new_client, new_invoice
    c = new_client(api, "Quiet")
    task = api.post("/api/items", json={"kind": "task", "client_id": c["id"], "date": "2026-12-03", "title": "Fix door",
                                        "lines": [{"text": "Fix door", "qty": 1, "price": 0}]}).json()
    paid = api.post("/api/items", json={"kind": "invoice", "client_id": c["id"], "from_item_id": task["id"], "date": "2026-12-03",
                                        "lines": [{"text": "Fix door", "qty": 1, "price": 150}], "status": "paid",
                                        "payment_method": "Cash", "paid_date": "2026-12-03"})
    assert paid.status_code == 201, paid.text
    assert paid.json()["status"] == "paid" and paid.json()["from_item_id"] == task["id"]
    related = api.get(f"/api/items/{task['id']}/related").json()
    assert [r["id"] for r in related if r["kind"] == "invoice"] == [paid.json()["id"]]
    # an invoice made on its own earlier gets linked instead of a second income
    other = new_invoice(api, c["id"])
    linked = api.patch(f"/api/items/{other['id']}", json={"from_item_id": task["id"]}).json()
    assert linked["from_item_id"] == task["id"]
    assert len([r for r in api.get(f"/api/items/{task['id']}/related").json() if r["kind"] == "invoice"]) == 2
