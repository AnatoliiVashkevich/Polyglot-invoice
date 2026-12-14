"""The entry's estimate / invoice (SPEC §2): the PDF in the client's language, the numbers, the translations kept in
the lines, "In my language" (what the client reads, translated back), and the client's signature."""
import pytest

import ai
import main
from tests.test_api import api, client_as, fake, new_client, new_entry, OTHER  # noqa: F401  (pytest fixtures)

PNG = "data:image/png;base64,iVBORw0KGgo="
LINES = [{"text": "Замена смесителя", "qty": 1, "price": 150, "kind": "work"},
         {"text": "Смеситель", "qty": 1, "price": 80, "kind": "material"}]


@pytest.fixture
def made(monkeypatch):
    """The PDF drawing is replaced: each call keeps what it was given (the item, the client, the language)."""
    calls = []

    def build(item, client, business, lang="en"):
        calls.append({"item": item, "client": client, "lang": lang})
        return b"%PDF-fake"
    monkeypatch.setattr(main.invoice_pdf, "build_pdf", build)
    return calls


@pytest.fixture
def translator(monkeypatch):
    """A fake AI translator: "[es] text". Keeps every call, to see what is asked again."""
    asked = []

    def translate(texts, lang, trade="", strict=True):
        asked.append((lang, list(texts)))
        return [f"[{lang}] {t}" for t in texts]
    monkeypatch.setattr(main.ai, "translate_texts", translate)
    return asked


def test_the_first_pdf_gives_the_number_and_keeps_it(api, made, translator):
    cid = new_client(api, preferred_language="es")["id"]
    a = new_entry(api, client_id=cid, lines=LINES)
    b = new_entry(api, client_id=cid, lines=LINES)
    r = api.get(f"/api/entries/{a['id']}/pdf", params={"doc": "estimate"})
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf"
    assert 'filename="EST-0001-ES.pdf"' in r.headers["content-disposition"]
    assert api.get(f"/api/entries/{a['id']}").json()["est_number"] == "EST-0001"
    api.get(f"/api/entries/{a['id']}/pdf", params={"doc": "estimate"})              # again: the same number
    api.get(f"/api/entries/{b['id']}/pdf", params={"doc": "estimate"})
    api.get(f"/api/entries/{b['id']}/pdf", params={"doc": "invoice"})
    got = api.get(f"/api/entries/{b['id']}").json()
    assert (got["est_number"], got["inv_number"]) == ("EST-0002", "INV-0001")
    assert [c["item"]["number"] for c in made] == ["EST-0001", "EST-0001", "EST-0002", "INV-0001"]
    assert api.get(f"/api/entries/{a['id']}/pdf", params={"doc": "bill"}).status_code == 422
    assert client_as(OTHER).get(f"/api/entries/{a['id']}/pdf", params={"doc": "invoice"}).status_code == 404


def test_lines_are_translated_once_and_a_changed_line_again(api, made, translator):
    cid = new_client(api, preferred_language="es")["id"]
    e = new_entry(api, client_id=cid, lines=LINES)
    api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice"})
    assert made[-1]["lang"] == "es"
    assert [x["text"] for x in made[-1]["item"]["lines"]] == ["[es] Замена смесителя", "[es] Смеситель"]
    api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "estimate"})
    assert len(translator) == 1                                        # remembered: the AI isn't asked again
    saved = api.get(f"/api/entries/{e['id']}").json()["lines"]
    assert saved[0]["tr"]["es"]["text"] == "[es] Замена смесителя"
    # the app sends the lines again without the translations, one line changed: only that one is translated again
    sent = [{**LINES[0]}, {**LINES[1], "text": "Смеситель Moen"}]
    api.patch(f"/api/entries/{e['id']}", json={"lines": sent})
    api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice"})
    assert translator[-1] == ("es", ["Смеситель Moen"])


def test_in_my_language_shows_what_the_client_reads_translated_back(api, made, translator):
    cid = new_client(api, preferred_language="en")["id"]
    e = new_entry(api, client_id=cid, lines=LINES[:1])
    r = api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice", "check": "ru"})
    assert 'filename="INV-0001-RU.pdf"' in r.headers["content-disposition"]
    assert translator == [("en", ["Замена смесителя"]), ("ru", ["[en] Замена смесителя"])]
    assert made[-1]["lang"] == "ru" and made[-1]["item"]["lines"][0]["text"] == "[ru] [en] Замена смесителя"
    api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice", "check": "ru"})
    assert len(translator) == 2                                        # both remembered


def test_the_pdf_is_in_the_language_picked_on_the_sheet(api, made, translator):
    """Owner, 2026-12-14: «Язык PDF» on the sheet, English unless changed: the client's language doesn't pick it."""
    cid = new_client(api, preferred_language="ru")["id"]
    e = new_entry(api, client_id=cid, lines=LINES[:1])
    r = api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice", "lang": "en"})
    assert 'filename="INV-0001-EN.pdf"' in r.headers["content-disposition"]
    assert made[-1]["lang"] == "en" and made[-1]["item"]["lines"][0]["text"] == "[en] Замена смесителя"
    # "In my language" checks the language picked, not the client's
    api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice", "lang": "es", "check": "ru"})
    assert translator == [("en", ["Замена смесителя"]), ("es", ["Замена смесителя"]), ("ru", ["[es] Замена смесителя"])]
    assert made[-1]["lang"] == "ru" and made[-1]["item"]["lines"][0]["text"] == "[ru] [es] Замена смесителя"
    assert api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice", "lang": "fr"}).status_code == 422


def test_without_the_ai_the_pdf_keeps_the_users_words_and_says_so(api, made):
    cid = new_client(api, preferred_language="es")["id"]
    e = new_entry(api, client_id=cid, lines=LINES)
    r = api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice"})
    assert r.status_code == 200 and r.headers.get("x-not-translated") == "1"
    assert [x["text"] for x in made[-1]["item"]["lines"]] == ["Замена смесителя", "Смеситель"]
    ru = new_client(api, name="Иван", preferred_language="ru")["id"]   # already in the client's language: no AI needed
    e2 = new_entry(api, client_id=ru, lines=LINES)
    assert "x-not-translated" not in api.get(f"/api/entries/{e2['id']}/pdf", params={"doc": "invoice"}).headers


def test_the_documents_language_when_the_client_has_none_and_the_task_when_no_sheet(api, made, fake):
    api.patch("/api/settings", json={"doc_language": "pt"})
    e = new_entry(api, description="Покраска двери", amount=120)
    api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice"})
    item = made[-1]["item"]
    assert made[-1]["lang"] == "pt" and made[-1]["client"] == {}
    assert [(x["text"], x["price"]) for x in item["lines"]] == [("Покраска двери", 120)] and item["total"] == 120
    assert fake.tables["entries"][e["id"]]["lines"] == []             # nothing added to the entry but its number


def test_what_the_pdf_prints(api, made):
    cid = new_client(api, preferred_language="ru")["id"]
    api.patch("/api/settings", json={"invoice_terms": "Гарантия 1 год"})
    e = new_entry(api, client_id=cid, address="5 Oak St", money_status="waiting", due_date="2026-12-20", tax_rate=7,
                  lines=[*LINES, {"text": "Лампа", "qty": 2, "price": 50, "kind": "product"}, {"text": "", "price": 0}])
    api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice"})
    item = made[-1]["item"]
    assert len(item["lines"]) == 3                                      # the empty line is left out
    assert (item["subtotal"], item["tax"], item["total"]) == (330, 7, 337)
    assert (item["date"], item["due_date"], item["status"], item["address"]) == ("2026-12-08", "2026-12-20", "", "5 Oak St")
    assert item["terms"] == "Гарантия 1 год"
    api.patch(f"/api/entries/{e['id']}", json={"money_status": "paid"})
    api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "invoice"})
    assert (made[-1]["item"]["status"], made[-1]["item"]["paid_date"]) == ("paid", "2026-12-08")


def test_the_real_pdf_with_a_signed_estimate(api):
    cid = new_client(api, preferred_language="ru")["id"]
    e = new_entry(api, client_id=cid, lines=LINES)
    api.patch(f"/api/entries/{e['id']}", json={"client_signature": PNG, "client_signed_name": "Анна"})
    for doc in ("estimate", "invoice"):
        r = api.get(f"/api/entries/{e['id']}/pdf", params={"doc": doc})
        assert r.status_code == 200 and r.content.startswith(b"%PDF")


def test_the_client_signs_the_estimate_and_a_change_removes_it(api, fake):
    e = new_entry(api, lines=LINES)
    signed = api.patch(f"/api/entries/{e['id']}", json={"client_signature": PNG, "client_signed_name": " Ann Lee "}).json()
    assert signed["client_signed"] is True and signed["client_signed_name"] == "Ann Lee" and signed["client_signed_at"]
    assert "client_signature" not in signed                            # the picture stays on the server
    assert all("client_signature" not in r for r in api.get("/api/entries", params={"client_id": ""}).json())
    kept = api.patch(f"/api/entries/{e['id']}", json={"description": "New note", "entry_time": "09:00"}).json()
    assert kept["client_signed"] is True                               # not what was signed: the signature stays
    changed = api.patch(f"/api/entries/{e['id']}", json={"lines": [{**LINES[0], "price": 175}]}).json()
    assert changed["client_signed"] is False and changed["client_signed_name"] == ""
    api.patch(f"/api/entries/{e['id']}", json={"client_signature": PNG, "client_signed_name": "Ann", "tax_rate": 5})
    assert api.get(f"/api/entries/{e['id']}").json()["client_signed"] is True   # signed together with the change
    assert api.patch(f"/api/entries/{e['id']}", json={"client_signature": ""}).json()["client_signed"] is False
    assert api.patch(f"/api/entries/{e['id']}", json={"client_signature": "nope"}).status_code == 422
    fresh = new_entry(api, lines=LINES, client_signature=PNG, client_signed_name="Bob")
    assert fresh["client_signed"] is True and fresh["client_signed_at"]


def test_a_tax_rate_typed_on_a_sheet_is_the_next_entries_rate(api):
    e = new_entry(api)
    assert e["tax_rate"] == 0
    api.patch(f"/api/entries/{e['id']}", json={"tax_rate": 7})
    assert api.get("/api/settings").json()["tax_rate"] == 7
    assert new_entry(api)["tax_rate"] == 7


def test_ai_translator_signature_is_what_the_server_calls():
    """The fake above stands in for this function: same name and arguments."""
    import inspect
    assert list(inspect.signature(ai.translate_texts).parameters) == ["texts", "lang", "trade", "strict"]


def test_a_price_the_ai_suggested_stays_marked_until_the_user_types_one(api, made, translator):
    """🎤 on the sheet (PLAN step 3): "Insert with AI prices" puts the AI's price in, marked (grey in the app). The mark
    is kept with the line, the PDF prints the price like any other, and a line sent without the mark loses it."""
    cid = new_client(api, preferred_language="es")["id"]
    lines = [{"text": "Установка раковины", "qty": 1, "price": 225, "kind": "work", "ai_price": True},
             {"text": "Сифон", "qty": 1, "price": 0, "kind": "material", "ai_price": None}]
    e = new_entry(api, client_id=cid, lines=lines)
    got = api.get(f"/api/entries/{e['id']}").json()["lines"]
    assert got[0]["ai_price"] is True and "ai_price" not in got[1]   # an empty mark is not kept
    api.get(f"/api/entries/{e['id']}/pdf", params={"doc": "estimate"})
    assert made[-1]["item"]["lines"][0]["price"] == 225 and made[-1]["item"]["total"] == 225
    typed = [{**got[0], "price": 200}]
    typed[0].pop("ai_price")
    api.patch(f"/api/entries/{e['id']}", json={"lines": typed})
    assert "ai_price" not in api.get(f"/api/entries/{e['id']}").json()["lines"][0]
