"""Expenses (what the user paid): saved from an invoice's materials now, the Money screen later (step 8)."""
from tests.test_api import api, client_as, fake, new_client, new_invoice, OTHER  # noqa: F401  (pytest fixtures)


def test_add_list_change_and_delete_an_expense(api):
    cid = new_client(api)["id"]
    inv = new_invoice(api, cid)
    r = api.post("/api/expenses", json={"description": "Tile", "amount": 120.5, "client_id": cid, "item_id": inv["id"]})
    assert r.status_code == 201 and r.json()["date"] == "2026-11-19"
    eid = r.json()["id"]
    api.post("/api/expenses", json={"description": "Gas", "amount": 40, "date": "2026-10-02"})
    nov = api.get("/api/expenses", params={"start": "2026-11-01", "end": "2026-11-30"}).json()
    assert [(e["description"], e["client_name"]) for e in nov] == [("Tile", "Ann Lee")]
    assert api.patch(f"/api/expenses/{eid}", json={"amount": 99}).json()["amount"] == 99
    assert api.delete(f"/api/expenses/{eid}").status_code == 204
    assert api.patch(f"/api/expenses/{eid}", json={"amount": 1}).status_code == 404


def test_expenses_check_their_links_amounts_and_owner(api):
    assert api.post("/api/expenses", json={"amount": 5, "item_id": "nope"}).status_code == 404
    assert api.post("/api/expenses", json={"amount": 5, "client_id": "nope"}).status_code == 404
    assert api.post("/api/expenses", json={"amount": -5}).status_code == 422
    eid = api.post("/api/expenses", json={"amount": 5}).json()["id"]
    assert api.patch(f"/api/expenses/{eid}", json={"item_id": "nope"}).status_code == 404
    assert client_as(OTHER).delete(f"/api/expenses/{eid}").status_code == 404
    assert client_as(OTHER).get("/api/expenses").json() == []


def test_money_screen_counts_received_tax_expenses_profit_and_waiting(api):
    """§10: received in the period (by paid date), sales tax not income, profit, set aside, waiting (any date)."""
    api.patch("/api/settings", json={"tax_rate": 10, "tax_setaside_pct": 25})
    cid = new_client(api)["id"]
    paid = new_invoice(api, cid, lines=[{"text": "Door", "qty": 2, "price": 200}, {"text": "Vanity cabinet", "price": 64.5, "kind": "product"}])   # 400 work + 64.50 product + 6.45 tax = 470.95
    api.patch(f"/api/items/{paid['id']}", json={"status": "paid", "paid_date": "2026-11-05", "payment_method": "Zelle"})
    old = new_invoice(api, cid, lines=[{"text": "Door", "qty": 2, "price": 200}, {"text": "Vanity cabinet", "price": 64.5, "kind": "product"}])    # paid last month: not in November
    api.patch(f"/api/items/{old['id']}", json={"status": "paid", "paid_date": "2026-10-30"})
    late = new_invoice(api, cid, date="2026-09-01", lines=[{"text": "Door", "qty": 2, "price": 200}, {"text": "Vanity cabinet", "price": 64.5, "kind": "product"}])
    api.patch(f"/api/items/{late['id']}", json={"status": "requested", "due_date": "2026-09-10"})
    soon = new_invoice(api, cid, lines=[{"text": "Door", "qty": 2, "price": 200}, {"text": "Vanity cabinet", "price": 64.5, "kind": "product"}])
    api.patch(f"/api/items/{soon['id']}", json={"status": "requested", "due_date": "2026-12-30"})
    new_invoice(api, cid)          # not sent yet: not waiting
    api.post("/api/expenses", json={"store": "Home Depot", "amount": 70.95, "date": "2026-11-06", "client_id": cid})
    api.post("/api/expenses", json={"description": "Gas", "amount": 10, "date": "2026-12-01"})

    m = api.get("/api/money", params={"start": "2026-11-01", "end": "2026-11-30"}).json()
    assert (m["received"], m["sales_tax"], m["expenses"]) == (470.95, 6.45, 70.95)
    assert (m["expenses_general"], m["expenses_clients"]) == (0, 70.95)
    assert m["entries"][0]["client_id"] == cid
    assert m["profit"] == 393.55 and m["set_aside"] == 98.39 and m["setaside_pct"] == 25
    assert (m["waiting"], m["waiting_count"], m["overdue_count"]) == (941.9, 2, 1)
    assert [(x["type"], x["date"], x["title"], x["amount"]) for x in m["entries"]] == [
        ("expense", "2026-11-06", "Home Depot", -70.95),
        ("payment", "2026-11-05", "Ann Lee", 470.95),
    ]
    assert m["entries"][1]["method"] == "Zelle" and m["entries"][0]["client_name"] == "Ann Lee"
    # tap Waiting: who still owes, the late one first
    assert [(x["id"], x["late"], x["title"], x["amount"]) for x in m["waiting_entries"]] == [
        (late["id"], True, "Ann Lee", 470.95),
        (soon["id"], False, "Ann Lee", 470.95),
    ]


def test_money_screen_with_a_loss_sets_nothing_aside_and_checks_the_period(api):
    api.post("/api/expenses", json={"description": "Ladder", "amount": 200, "date": "2026-11-02"})
    m = api.get("/api/money", params={"start": "2026-11-01", "end": "2026-11-30"}).json()
    assert (m["profit"], m["set_aside"], m["waiting"]) == (-200, 0, 0)
    assert (m["expenses_general"], m["expenses_clients"]) == (200, 0)   # not linked to a client = general business
    assert api.get("/api/money", params={"start": "2026-11-30", "end": "2026-11-01"}).status_code == 422
    assert api.get("/api/money", params={"start": "nope", "end": "2026-11-01"}).status_code == 422
    assert client_as(OTHER).get("/api/money", params={"start": "2026-11-01", "end": "2026-11-30"}).json()["expenses"] == 0



def _money_data(api):
    cid = new_client(api)["id"]
    inv = new_invoice(api, cid)
    api.patch(f"/api/items/{inv['id']}", json={"status": "paid", "paid_date": "2026-11-05", "payment_method": "Zelle"})
    late = new_invoice(api, cid)
    api.patch(f"/api/items/{late['id']}", json={"status": "requested", "due_date": "2026-11-01"})
    api.post("/api/expenses", json={"store": "Home Depot", "amount": 70.95, "date": "2026-11-06", "client_id": cid,
                                    "category": "Materials", "description": "Плитка"})
    api.post("/api/expenses", json={"store": "Shell", "amount": 40, "date": "2026-11-07", "category": "Gas and vehicle"})
    return {"start": "2026-11-01", "end": "2026-11-30"}


def test_money_report_as_csv_follows_the_filter(api):
    period = _money_data(api)
    r = api.get("/api/money/export", params={**period, "filter": "all", "format": "csv"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert 'filename="money-payments-and-expenses-2026-11-01-to-2026-11-30.csv"' in r.headers["content-disposition"]
    text = r.content.decode("utf-8-sig")
    assert "Received,464.50" in text and "General business,40.00" in text and "For clients,70.95" in text
    assert "Payment,Ann Lee,INV-0001,Zelle" in text and "Home Depot (for Ann Lee)" in text and "Плитка" in text
    general = api.get("/api/money/export", params={**period, "filter": "general", "format": "csv"}).content.decode("utf-8-sig")
    assert "Shell" in general and "Home Depot (for" not in general and ",Payment," not in general
    waiting = api.get("/api/money/export", params={**period, "filter": "waiting", "format": "csv"}).content.decode("utf-8-sig")
    assert "Waiting,Ann Lee,INV-0002,due 2026-11-01 (late)" in waiting


def test_money_report_as_excel_and_pdf(api):
    period = _money_data(api)
    x = api.get("/api/money/export", params={**period, "filter": "clients", "format": "xlsx"})
    assert x.status_code == 200 and x.content[:2] == b"PK"   # an .xlsx is a zip
    from io import BytesIO
    from openpyxl import load_workbook
    ws = load_workbook(BytesIO(x.content)).active
    values = [c for row in ws.iter_rows(values_only=True) for c in row if c is not None]
    assert "Home Depot (for Ann Lee)" in values and "Shell" not in values and -70.95 in values
    p = api.get("/api/money/export", params={**period, "filter": "received", "format": "pdf"})
    assert p.status_code == 200 and p.content[:5] == b"%PDF-"
    empty = api.get("/api/money/export", params={"start": "2025-01-01", "end": "2025-01-31", "format": "pdf"})
    assert empty.status_code == 200 and empty.content[:5] == b"%PDF-"


def test_money_report_checks_its_choices(api):
    base = {"start": "2026-11-01", "end": "2026-11-30"}
    assert api.get("/api/money/export", params={**base, "format": "doc"}).status_code == 422
    assert api.get("/api/money/export", params={**base, "filter": "everything"}).status_code == 422
    assert api.get("/api/money/export", params={"start": "2026-12-01", "end": "2026-11-01"}).status_code == 422



def test_money_report_with_several_filters_at_once(api):
    period = _money_data(api)
    r = api.get("/api/money/export", params={**period, "filter": "received,waiting", "format": "csv"})
    assert 'filename="money-received-and-waiting-for-money-2026-11-01-to-2026-11-30.csv"' in r.headers["content-disposition"]
    text = r.content.decode("utf-8-sig")
    assert "Money report: Received + Waiting for money" in text
    assert "Payment,Ann Lee,INV-0001" in text and "Waiting,Ann Lee,INV-0002" in text and "Shell" not in text
    both = api.get("/api/money/export", params={**period, "filter": "general,clients", "format": "csv"}).content.decode("utf-8-sig")
    assert "Shell" in both and "Home Depot" in both and ",Payment," not in both
    assert api.get("/api/money/export", params={**period, "filter": "received,nope"}).status_code == 422
    assert api.get("/api/money/export", params={**period, "filter": "all", "format": "csv"}).status_code == 200



def test_money_report_is_grouped_by_type_then_category_with_subtotals(api):
    """Owner, 2026-11-20: group by type, then by the second category, by default."""
    period = _money_data(api)
    api.post("/api/expenses", json={"store": "Lowe's", "amount": 9.05, "date": "2026-11-03", "category": "Materials"})
    text = api.get("/api/money/export", params={**period, "format": "csv"}).content.decode("utf-8-sig")
    rows = text.splitlines()
    assert rows.index("Received") < rows.index(",Zelle") < rows.index("Expenses")
    assert rows.index("Expenses") < rows.index(",Materials") < rows.index(",Gas and vehicle")   # categories in their order
    assert ",,Materials: total,,,,,-80.00" in text and ",,Gas and vehicle: total,,,,,-40.00" in text
    assert ",,Expenses: total,,,,,-120.00" in text
    assert ",,Zelle: total,,,,,464.50" in text and ",,Received: total,,,,,464.50" in text
    waiting = api.get("/api/money/export", params={**period, "filter": "waiting", "format": "csv"}).content.decode("utf-8-sig")
    assert "Waiting for money" in waiting and ",Late" in waiting
    x = api.get("/api/money/export", params={**period, "format": "xlsx"})
    from io import BytesIO
    from openpyxl import load_workbook
    values = [c for row in load_workbook(BytesIO(x.content)).active.iter_rows(values_only=True) for c in row if c is not None]
    assert "Materials: total" in values and "Expenses: total" in values
    p = api.get("/api/money/export", params={**period, "format": "pdf"})
    assert p.status_code == 200 and p.content[:5] == b"%PDF-"



def test_money_report_in_the_chosen_language(api, monkeypatch):
    """Owner, 2026-11-21: the report in the language chosen before making it; the AI translates the user's own words."""
    from types import SimpleNamespace as NS
    import ai
    from tests.test_ai import FakeResponses
    period = _money_data(api)
    text = api.get("/api/money/export", params={**period, "format": "csv", "lang": "ru"}).content.decode("utf-8-sig")
    assert "Финансовый отчёт: Оплаты и расходы" in text and "Период,с 2026-11-01 по 2026-11-30" in text
    assert "Материалы" in text and "Прибыль" in text and "Home Depot (для Ann Lee)" in text   # names stay as written
    assert "Материалы: итого" in text and "Дата,Тип,Клиент / Магазин" in text
    # the user's own words go through the AI (here: a fake one answering in Spanish)
    fake = FakeResponses(answer=ai.AiTranslations(items=[ai.AiTranslation(source="Zelle", text="Zelle", odd=False),
                                                          ai.AiTranslation(source="Плитка", text="Azulejos", odd=False)]))
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=fake))
    es = api.get("/api/money/export", params={**period, "format": "csv", "lang": "es"}).content.decode("utf-8-sig")
    assert "Informe de dinero" in es and "Azulejos" in es and "Plitka" not in es and "Gastos: total" in es
    assert api.get("/api/money/export", params={**period, "lang": "xx"}).status_code == 422



class EchoTranslator:
    """Answers like the AI for any language: "FR:" + the text, keeping {slots}; counts the calls."""
    def __init__(self, prefix="FR:"):
        self.calls, self.prefix = 0, prefix

    def parse(self, **kw):
        from types import SimpleNamespace as NS
        import ai
        self.calls += 1
        texts = [t.split(". ", 1)[1] for t in kw["input"].split("\n")]
        return NS(output_parsed=ai.AiTranslations(items=[
            ai.AiTranslation(source=f"{i + 1}. {t}", text=f"{i + 1}. {self.prefix}{t}", odd=False) for i, t in enumerate(texts)]))


def test_money_report_in_any_language_words_translated_once_and_saved(api, monkeypatch, tmp_path):
    """Owner, 2026-11-21: any language; the fixed words are translated by the AI once, then reused."""
    from types import SimpleNamespace as NS
    import ai
    import report_i18n
    monkeypatch.setattr(report_i18n, "CACHE_DIR", tmp_path)
    echo = EchoTranslator()
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=echo))
    period = _money_data(api)
    text = api.get("/api/money/export", params={**period, "format": "csv", "lang": "fr"}).content.decode("utf-8-sig")
    assert "FR:Money report" in text and "FR:Materials" in text and "FR:Плитка" in text and "Home Depot" in text
    calls = echo.calls                                    # the words + the user's own words
    assert (tmp_path / "fr.json").exists()
    again = api.get("/api/money/export", params={**period, "format": "xlsx", "lang": "fr"})
    assert again.status_code == 200 and echo.calls == calls + 1   # only the user's own words this time


def test_a_lost_slot_stays_english_and_no_ai_means_english(api, monkeypatch, tmp_path):
    import report_i18n
    monkeypatch.setattr(report_i18n, "CACHE_DIR", tmp_path)
    period = _money_data(api)
    text = api.get("/api/money/export", params={**period, "format": "csv", "lang": "de"}).content.decode("utf-8-sig")
    assert "Money report" in text and not (tmp_path / "de.json").exists()    # no AI in tests: English, nothing saved
    assert report_i18n._placeholders("{name}: total") == {"{name}"}


def test_pdf_only_where_the_font_has_the_letters(api):
    period = _money_data(api)
    r = api.get("/api/money/export", params={**period, "format": "pdf", "lang": "zh"})
    assert r.status_code == 422 and "Excel or CSV" in r.json()["detail"]
    assert api.get("/api/money/export", params={**period, "format": "csv", "lang": "zh"}).status_code == 200
    langs = api.get("/api/languages").json()
    assert {"code": "fr", "name": "French", "native": "Français", "pdf": True} in langs
    assert [x["name"] for x in langs] == sorted(x["name"] for x in langs) and len(langs) > 40



def test_report_own_words_translated_even_when_a_brand_name_stays_latin(api, monkeypatch):
    """2026-11-21 (owner: "not everything translated"): "Zelle" stays Latin in Russian; that must not stop the rest."""
    from types import SimpleNamespace as NS
    import ai

    class RuTranslator:
        def parse(self, **kw):
            texts = [x.split(". ", 1)[1] for x in kw["input"].splitlines()]
            ru = {"Zelle": "Zelle", "Gas": "Бензин"}
            return NS(output_parsed=ai.AiTranslations(items=[
                ai.AiTranslation(source=f"{i + 1}. {x}", text=f"{i + 1}. {ru.get(x, x)}", odd=False) for i, x in enumerate(texts)]))
    monkeypatch.setattr(ai, "_client", lambda: NS(responses=RuTranslator()))
    period = _money_data(api)
    api.post("/api/expenses", json={"store": "Chevron", "amount": 12, "date": "2026-11-08", "description": "Gas"})
    text = api.get("/api/money/export", params={**period, "format": "csv", "lang": "ru"}).content.decode("utf-8-sig")
    assert "Бензин" in text and "Zelle" in text and ",Gas," not in text


def test_the_report_pdf_says_the_payment_method_once_in_its_group_not_in_every_row(api):
    # owner, 2026-12-01: the method was shown twice (the group and a column) and Sales tax ran into Amount
    import money_export
    assert "Category / Method" not in money_export.PDF_COLUMNS and len(money_export.PDF_COLUMNS) == 7
    row = money_export._cells({"type": "waiting", "date": "2026-11-01", "title": "Ann", "number": "INV-1",
                               "due_date": "2026-11-10", "late": True, "amount": 50})
    assert money_export.pdf_cells(row)[4] == "due 2026-11-10 (late)"   # waiting: the due date moves to "What"
    paid = money_export._cells({"type": "payment", "date": "2026-11-01", "title": "Ann", "number": "INV-1",
                                "method": "Zelle", "amount": 50})
    assert "Zelle" not in money_export.pdf_cells(paid)   # the group above the row says "Zelle"
    period = _money_data(api)
    from io import BytesIO
    from pypdf import PdfReader
    p = api.get("/api/money/export", params={**period, "format": "pdf"})
    text = "\n".join(page.extract_text() for page in PdfReader(BytesIO(p.content)).pages)
    assert "Category / Method" not in text and "Sales tax" in text
