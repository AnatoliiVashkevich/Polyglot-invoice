"""«Создать отчёт» on the Money screen (owner, 2026-12-14): income, expenses, the job schedule and the clients for a
period, as CSV / Excel / PDF, in the app's language."""
import csv
from io import BytesIO, StringIO

from tests.test_api import OTHER, TODAY, api, client_as, fake, new_client, new_entry  # noqa: F401  (pytest fixtures)

DEC = {"start": "2026-12-01", "end": "2026-12-31"}
ALL = "income,expenses,jobs,clients"


def report(api, **params):
    r = api.get("/api/report", params={**DEC, **params})
    assert r.status_code == 200, r.text
    return r


def csv_rows(r) -> list[list[str]]:
    return list(csv.reader(StringIO(r.content.decode("utf-8-sig"))))


def part(rows: list[list[str]], title: str) -> list[list[str]]:
    """One part of the CSV: from its title to the empty row after it (the title and the column names left out)."""
    start = rows.index([title]) + 2
    end = next((i for i in range(start, len(rows)) if not rows[i]), len(rows))
    return rows[start:end]


def a_month_of_work(api):
    ann = new_client(api, email="ann@example.com", address="1 Main St", notes="gate code 12",
                     addresses=[{"label": "Rental", "address": "5 Oak Ave"}], preferred_language="es")
    ivan = new_client(api, name="Ivan Petrov")
    new_entry(api, client_id=ann["id"], description="Fixed the door", amount=300, money_status="paid",
              entry_date="2026-12-01", paid_at="2026-12-02")
    new_entry(api, description="Paid in November", amount=999, money_status="paid", entry_date="2026-11-28",
              paid_at="2026-11-30")
    new_entry(api, client_id=ivan["id"], description="Free check", money_status="paid", entry_date="2026-12-03",
              paid_at="2026-12-03")
    new_entry(api, client_id=ivan["id"], description="Outlets", amount=80, money_status="waiting",
              entry_date="2026-12-01", due_date="2026-12-05")
    new_entry(api, client_id=ann["id"], site_client_id=ivan["id"], address="5 Oak Ave", description="Ceiling fan",
              entry_date="2026-12-10", entry_time="09:30")
    new_entry(api, description="November job", entry_date="2026-11-20")
    api.post("/api/expenses", json={"store": "Home Depot", "category": "Materials", "description": "Hinges",
                                    "amount": 84.5, "date": "2026-12-06", "client_id": ann["id"]})
    api.post("/api/expenses", json={"store": "Gas", "amount": 40, "date": "2026-11-02"})


def test_the_report_has_each_part_of_the_period(api):
    a_month_of_work(api)
    r = report(api, parts=ALL, format="csv")
    assert r.headers["content-type"].startswith("text/csv")
    assert 'filename="report-2026-12-01-to-2026-12-31.csv"' in r.headers["content-disposition"]
    rows = csv_rows(r)
    assert rows[:2] == [["Report"], ["Period", "2026-12-01 to 2026-12-31"]]
    assert ["Received", "300.00"] in rows and ["Spent", "84.50"] in rows and ["Earned", "215.50"] in rows
    # income: paid in the period, by the day paid; the free job is not income, November's payment is not in
    assert part(rows, "Income") == [["2026-12-02", "Ann Lee", "Fixed the door", "300.00"], ["Total", "", "", "300.00"]]
    assert part(rows, "Expenses") == [["2026-12-06", "Home Depot", "Materials", "Hinges", "Ann Lee", "84.50"],
                                      ["Total", "", "", "", "", "84.50"]]
    # the job schedule: every task of the period, its status (a debt past its day is Late), the person we go to
    assert part(rows, "Job schedule") == [
        ["2026-12-01", "", "Ann Lee", "", "Fixed the door", "300.00", "Paid", "", "2026-12-02"],
        ["2026-12-01", "", "Ivan Petrov", "", "Outlets", "80.00", "Late", "2026-12-05", ""],
        ["2026-12-03", "", "Ivan Petrov", "", "Free check", "", "No charge", "", "2026-12-03"],
        ["2026-12-10", "09:30", "Ann Lee", "Ivan Petrov, 5 Oak Ave", "Ceiling fan", "", "Scheduled", "", ""],
    ]
    # the clients: every card, whatever the period
    assert part(rows, "Clients") == [
        ["Ann Lee", "555-0100", "ann@example.com", "1 Main St", "Rental: 5 Oak Ave", "Español", "gate code 12"],
        ["Ivan Petrov", "555-0100", "", "", "", "", ""],
    ]


def test_only_the_parts_chosen_and_only_my_own(api, fake):
    new_client(api)
    other = client_as(OTHER)
    other.post("/api/clients", json={"name": "Not mine"})
    me = client_as("u1")
    rows = csv_rows(report(me, parts="clients", format="csv"))
    assert not any(r and r[0] in ("Received", "Spent", "Earned") for r in rows)   # no money part: no money numbers
    assert part(rows, "Clients") == [["Ann Lee", "555-0100", "", "", "", "", ""]]
    assert ["Income"] not in rows and ["Job schedule"] not in rows


def test_excel_and_pdf_in_the_apps_language(api):
    from openpyxl import load_workbook

    a_month_of_work(api)
    r = report(api, parts=ALL, format="xlsx", lang="ru")
    assert r.content[:2] == b"PK"
    book = load_workbook(BytesIO(r.content))
    assert book.sheetnames == ["Итоги", "Доходы", "Расходы", "График работ", "Клиенты"]
    assert [c.value for c in book["Доходы"][1]] == ["Оплачено", "Клиент", "Работа", "Сумма"]
    assert [c.value for c in book["Доходы"][2]] == ["2026-12-02", "Ann Lee", "Fixed the door", 300]
    statuses = [row[6].value for row in book["График работ"].iter_rows(min_row=2)]
    assert statuses == ["Оплачено", "Просрочено", "Без оплаты", "Запланировано"]
    assert book["Итоги"]["A6"].value == "Заработано" and book["Итоги"]["B6"].value == 215.5
    for parts in (ALL, "clients"):
        pdf = report(api, parts=parts, format="pdf", lang="ru")
        assert pdf.content[:4] == b"%PDF" and pdf.headers["content-type"] == "application/pdf"


def test_an_empty_period_still_makes_a_report(api):
    r = report(api, parts=ALL, format="pdf")
    assert r.content[:4] == b"%PDF"
    rows = csv_rows(report(api, parts="income,expenses", format="csv"))
    assert ["Earned", "0.00"] in rows and part(rows, "Income") == [["Total", "", "", "0.00"]]


def test_the_report_checks_what_it_is_asked(api):
    def status(**params):
        return api.get("/api/report", params={**DEC, "parts": "income", **params}).status_code
    assert status() == 200
    assert status(start="2026-12-31", end="2026-12-01") == 422
    assert status(start="bad") == 422
    assert status(parts="") == 422 and status(parts="income,money") == 422
    assert status(format="doc") == 422
    assert status(lang="xx") == 422
