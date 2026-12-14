"""API rules with an in-memory fake database. Two users: ME ("u1") and OTHER ("u2") must never see each other's rows."""
import itertools

import pytest
from fastapi.testclient import TestClient

import auth
import main

ME, OTHER = "u1", "u2"
TODAY = "2026-12-08"


class FakeDB:
    """Just enough of database.py; refuses owner-table queries without an owner, like the real one."""
    OWNER_TABLES = {"clients", "entries", "expenses"}

    def __init__(self):
        self.ids = itertools.count(1)
        self.tables = {t: {} for t in self.OWNER_TABLES}
        self.businesses = {}
        self.photos = {}   # receipt photos: path -> bytes
        self.job_files = {}   # the tasks' photos and PDFs: path -> bytes

    def save_receipt(self, owner, name, data, content_type):
        path = f"{owner}/{name}"
        self.photos[path] = data
        return path

    def load_receipt(self, owner, path):
        assert path.startswith(f"{owner}/"), "photo of another owner"
        return self.photos[path]

    def delete_receipt(self, owner, path):
        assert path.startswith(f"{owner}/"), "photo of another owner"
        self.photos.pop(path, None)

    # the photos and PDFs added to a task: path -> bytes, listed by folder like the storage does
    def save_job_file(self, owner, path, data, content_type):
        assert path.startswith(f"{owner}/"), "file of another owner"
        self.job_files[path] = data
        return path

    def list_job_files(self, owner, folder):
        assert folder.startswith(f"{owner}/"), "file of another owner"
        return [{"name": p[len(folder) + 1:], "size": len(d)} for p, d in sorted(self.job_files.items()) if p.startswith(f"{folder}/")]

    def load_job_file(self, owner, path):
        assert path.startswith(f"{owner}/"), "file of another owner"
        return self.job_files[path]   # KeyError, like the storage's "not found"

    def delete_job_files(self, owner, paths):
        for p in paths:
            assert p.startswith(f"{owner}/"), "file of another owner"
            self.job_files.pop(p, None)

    def _rows(self, table, owner):
        assert table in self.OWNER_TABLES and owner, f"query on {table} without an owner"
        return [r for r in self.tables[table].values() if r["owner_id"] == owner]

    def list_rows(self, table, owner, order="created_at", gte=None, lte=None, **eq):
        rows = [dict(r) for r in self._rows(table, owner) if all(r.get(k) == v for k, v in eq.items())]
        rows = [r for r in rows if all(r.get(k) is not None and str(r.get(k)) >= v for k, v in (gte or {}).items())]
        rows = [r for r in rows if all(r.get(k) is not None and str(r.get(k)) <= v for k, v in (lte or {}).items())]
        return sorted(rows, key=lambda r: str(r.get(order)))

    def get_row(self, table, row_id, owner):
        row = next((r for r in self._rows(table, owner) if r["id"] == row_id), None)
        return dict(row) if row else None

    def insert_row(self, table, data, owner):
        n = next(self.ids)
        defaults = {"entries": {"money_status": "none", "amount": 0, "lines": [], "bundled_entry_ids": [], "site_client_id": None,
                                "entry_time": "", "address": "", "description": "", "due_date": None, "paid_at": None,
                                "est_number": "", "inv_number": ""}}.get(table, {})
        row = {"id": f"{table[:3]}{n}", "created_at": f"2026-12-08T00:{n:02d}:00", **defaults, **data, "owner_id": owner}
        self.tables[table][row["id"]] = row
        return dict(row)

    def update_row(self, table, row_id, data, owner):
        if not self.get_row(table, row_id, owner):
            return None
        self.tables[table][row_id].update({k: v for k, v in data.items() if k not in ("id", "owner_id")})
        return dict(self.tables[table][row_id])

    def delete_row(self, table, row_id, owner):
        if self.get_row(table, row_id, owner):
            self.tables[table].pop(row_id)

    def get_business(self, uid):
        return dict(self.businesses[uid]) if uid in self.businesses else None

    def create_business(self, uid, data):
        self.businesses[uid] = {"id": uid, "name": "", "tax_rate": 0, "due_days": 0, "invoice_terms": "", **data}
        return dict(self.businesses[uid])

    def update_business(self, uid, data):
        self.businesses[uid].update(data)
        return dict(self.businesses[uid])

    def today_local(self):
        return TODAY


@pytest.fixture
def fake(monkeypatch):
    f = FakeDB()
    monkeypatch.setattr(main, "db", f)
    monkeypatch.setattr(auth, "db", f)
    return f


def client_as(uid):
    main.app.dependency_overrides[auth.current_user] = lambda: uid
    return TestClient(main.app)


@pytest.fixture
def api(fake):
    yield client_as(ME)
    main.app.dependency_overrides.clear()


def new_client(api, name="Ann Lee", **extra):
    r = api.post("/api/clients", json={"name": name, "phone": "555-0100", **extra})
    assert r.status_code == 201, r.text
    return r.json()


def new_entry(api, **extra):
    r = api.post("/api/entries", json={"description": "Fixed the door", **extra})
    assert r.status_code == 201, r.text
    return r.json()


# ---------- sign in ----------
def test_routes_need_sign_in(fake):
    main.app.dependency_overrides.clear()
    assert TestClient(main.app).get("/api/entries").status_code == 401


def test_health_is_open():
    assert TestClient(main.app).get("/api/health").json() == {"status": "ok"}


# ---------- the main story: at the end of the day "they owe me", then "paid" ----------
def test_they_owe_me_then_paid(api):
    cid = new_client(api)["id"]
    e = new_entry(api, client_id=cid, amount=350, money_status="waiting")
    assert e["entry_date"] == TODAY and e["due_date"] == TODAY   # waiting without a date = due today
    assert e["client_name"] == "Ann Lee" and e["total"] == 350 and not e["late"] and not e["past"]
    paid = api.patch(f"/api/entries/{e['id']}", json={"money_status": "paid"}).json()
    assert paid["paid_at"] == TODAY and paid["due_date"] == TODAY   # paid keeps the due date (an invoice prints it)
    back = api.patch(f"/api/entries/{e['id']}", json={"money_status": "none"}).json()
    assert back["paid_at"] is None and back["due_date"] == TODAY   # the pay-by day stays (owner, 2026-12-14)


def test_a_planned_job_can_have_a_pay_by_day(api):
    """«Оплатить до» works with every status (owner, 2026-12-14: "в любой момент времени"); not late while planned."""
    e = new_entry(api, money_status="none", due_date="2026-12-01")
    assert e["due_date"] == "2026-12-01" and not e["late"]
    moved = api.patch(f"/api/entries/{e['id']}", json={"due_date": "2026-12-20"}).json()
    assert moved["due_date"] == "2026-12-20" and moved["money_status"] == "none"


def test_waiting_with_a_chosen_due_date_and_late_is_computed(api):
    e = new_entry(api, amount=100, money_status="waiting", due_date="2026-12-15")
    assert e["due_date"] == "2026-12-15" and not e["late"]
    old = new_entry(api, amount=80, money_status="waiting", entry_date="2026-11-20", due_date="2026-11-27")
    assert old["late"] is True
    # changing the due date of a waiting entry keeps it waiting
    moved = api.patch(f"/api/entries/{old['id']}", json={"due_date": "2026-12-20"}).json()
    assert moved["money_status"] == "waiting" and not moved["late"]


def test_paid_on_a_chosen_day_and_paying_again_keeps_the_day(api):
    e = new_entry(api, amount=50, money_status="paid", paid_at="2026-12-01")
    assert e["paid_at"] == "2026-12-01"
    again = api.patch(f"/api/entries/{e['id']}", json={"money_status": "paid"}).json()
    assert again["paid_at"] == "2026-12-01"


def test_a_past_day_without_a_money_mark_asks_were_you_there(api):
    past = new_entry(api, entry_date="2026-12-05")
    assert past["past"] is True
    assert new_entry(api, entry_date="2026-12-09")["past"] is False      # the future: nothing to ask yet
    done = api.patch(f"/api/entries/{past['id']}", json={"money_status": "paid", "amount": 0}).json()
    assert done["past"] is False                                         # "No payment" = paid $0


def test_the_calendar_asks_a_date_range_and_sorts_by_day_and_time(api):
    new_entry(api, description="late", entry_date="2026-12-08", entry_time="15:00")
    new_entry(api, description="no time", entry_date="2026-12-08")
    new_entry(api, description="early", entry_date="2026-12-08", entry_time="09:30")
    new_entry(api, description="next month", entry_date="2027-01-02")
    rows = api.get("/api/entries", params={"start": "2026-12-01", "end": "2026-12-31"}).json()
    assert [r["description"] for r in rows] == ["early", "late", "no time"]
    assert api.get("/api/entries", params={"start": "bad"}).status_code == 422


def test_a_clients_page_lists_their_entries(api):
    ann, bob = new_client(api)["id"], new_client(api, "Bob")["id"]
    new_entry(api, client_id=ann, description="A1")
    new_entry(api, client_id=bob, description="B1")
    assert [r["description"] for r in api.get("/api/entries", params={"client_id": ann}).json()] == ["A1"]


# ---------- «Куда ехать»: one client pays, the job is at another's place (owner, 2026-12-10) ----------
def test_the_job_can_be_at_another_clients_place(api):
    port, ivan = new_client(api, "United Port")["id"], new_client(api, "Ivan Petrov")["id"]
    e = new_entry(api, client_id=port, site_client_id=ivan, description="Fix the fence")
    assert (e["client_name"], e["site_client_name"]) == ("United Port", "Ivan Petrov")
    # the payer's page asks for what they pay for; the person's page also asks for the jobs at their place
    assert [r["id"] for r in api.get("/api/entries", params={"client_id": port}).json()] == [e["id"]]
    assert [r["id"] for r in api.get("/api/entries", params={"site_client_id": ivan}).json()] == [e["id"]]
    assert api.get("/api/entries", params={"client_id": ivan}).json() == []
    assert api.get("/api/entries", params={"site_client_id": port}).json() == []
    cleared = api.patch(f"/api/entries/{e['id']}", json={"site_client_id": None}).json()   # ✕ Убрать
    assert (cleared["site_client_id"], cleared["site_client_name"], cleared["client_name"]) == (None, "", "United Port")


def test_the_person_at_the_job_is_checked(api):
    port, ivan = new_client(api, "United Port")["id"], new_client(api, "Ivan Petrov")["id"]
    assert api.post("/api/entries", json={"client_id": port, "site_client_id": "nope"}).status_code == 404
    assert api.post("/api/entries", json={"client_id": port, "site_client_id": port}).status_code == 400
    e = new_entry(api, client_id=port, site_client_id=ivan)
    assert api.patch(f"/api/entries/{e['id']}", json={"client_id": ivan}).status_code == 400   # the same one twice
    swapped = api.patch(f"/api/entries/{e['id']}", json={"client_id": ivan, "site_client_id": None})
    assert swapped.status_code == 200 and swapped.json()["client_name"] == "Ivan Petrov"
    assert client_as(OTHER).post("/api/entries", json={"site_client_id": ivan}).status_code == 404


def test_entry_fields_are_checked(api):
    assert api.post("/api/entries", json={"client_id": "nope"}).status_code == 404
    assert api.post("/api/entries", json={"amount": -1}).status_code == 422
    assert api.post("/api/entries", json={"entry_time": "25:00"}).status_code == 422
    assert api.post("/api/entries", json={"money_status": "maybe"}).status_code == 422
    e = new_entry(api)
    assert api.patch(f"/api/entries/{e['id']}", json={"entry_date": None}).status_code == 400
    assert api.patch(f"/api/entries/{e['id']}", json={"money_status": None}).status_code == 400
    cleared = api.patch(f"/api/entries/{e['id']}", json={"entry_time": None, "description": None, "amount": None}).json()
    assert (cleared["entry_time"], cleared["description"], cleared["amount"]) == ("", "", 0)
    assert api.patch("/api/entries/nope", json={"amount": 1}).status_code == 404


def test_one_user_never_sees_or_changes_anothers_entries(api):
    e = new_entry(api, amount=10)
    other = client_as(OTHER)
    assert other.get(f"/api/entries/{e['id']}").status_code == 404
    assert other.patch(f"/api/entries/{e['id']}", json={"amount": 1}).status_code == 404
    assert other.delete(f"/api/entries/{e['id']}").status_code == 404
    assert other.get("/api/entries").json() == []


def test_delete_an_entry(api):
    e = new_entry(api)
    assert api.delete(f"/api/entries/{e['id']}").status_code == 204
    assert api.get(f"/api/entries/{e['id']}").status_code == 404


# ---------- the sheet (estimate / invoice lines): the amount IS the sheet's total ----------
def test_with_lines_the_amount_is_the_sheets_total_with_tax_on_products(api):
    api.patch("/api/settings", json={"tax_rate": 7})
    e = new_entry(api, amount=999, lines=[
        {"text": "Door installation", "qty": 1, "price": 650, "kind": "work"},
        {"text": "Hinges", "qty": 1, "price": 150, "kind": "material"},
        {"text": "Smart lock", "qty": 1, "price": 200, "kind": "product"}])
    assert e["tax_rate"] == 7 and (e["subtotal"], e["tax"], e["total"]) == (1000, 14, 1014)
    assert e["amount"] == 1014
    typed = api.patch(f"/api/entries/{e['id']}", json={"amount": 5}).json()
    assert typed["amount"] == 1014                                       # the sheet decides while it has lines
    no_tax = api.patch(f"/api/entries/{e['id']}", json={"tax_rate": 0}).json()
    assert no_tax["amount"] == 1000
    emptied = api.patch(f"/api/entries/{e['id']}", json={"lines": [], "amount": 300}).json()
    assert emptied["amount"] == 300 and emptied["total"] == 300           # no lines: the amount typed in


def test_one_discount_line_keeps_its_amount(api):
    e = new_entry(api, lines=[{"text": "Painting", "price": 500},
                              {"text": "Discount", "kind": "discount", "pct": 10},
                              {"text": "Second discount", "kind": "discount", "price": 5}])
    kinds = [x["kind"] for x in e["lines"]]
    assert kinds == ["work", "discount"] and e["amount"] == 450


def test_a_line_keeps_the_ais_price_range_also_after_a_price_of_his_own(api):
    e = new_entry(api, lines=[{"text": "Sink installation", "price": 175, "ai_price": True, "ai_low": 150, "ai_high": 300}])
    assert {k: e["lines"][0][k] for k in ("price", "ai_price", "ai_low", "ai_high")} == \
        {"price": 175, "ai_price": True, "ai_low": 150, "ai_high": 300}
    mine = api.patch(f"/api/entries/{e['id']}", json={"lines": [
        {"text": "Sink installation", "price": 200, "ai_low": 150, "ai_high": 300}]}).json()["lines"][0]
    assert (mine["price"], mine["ai_low"], mine["ai_high"], mine.get("ai_price")) == (200, 150, 300, None)
    assert api.patch(f"/api/entries/{e['id']}", json={"lines": [{"text": "x", "ai_low": -5}]}).status_code == 422


# ---------- one invoice for several jobs ----------
def test_paying_an_invoice_with_other_entries_pays_them_too(api):
    cid = new_client(api)["id"]
    a = new_entry(api, client_id=cid, amount=100, money_status="waiting", entry_date="2026-12-01")
    b = new_entry(api, client_id=cid, amount=200, money_status="waiting", entry_date="2026-12-03")
    main_one = new_entry(api, client_id=cid, amount=50, money_status="waiting", bundled_entry_ids=[a["id"], b["id"]])
    api.patch(f"/api/entries/{main_one['id']}", json={"money_status": "paid", "paid_at": "2026-12-08"})
    for x in (a, b):
        got = api.get(f"/api/entries/{x['id']}").json()
        assert (got["money_status"], got["paid_at"]) == ("paid", "2026-12-08")


def test_a_bundle_checks_its_entries(api):
    e = new_entry(api)
    assert api.patch(f"/api/entries/{e['id']}", json={"bundled_entry_ids": [e["id"]]}).status_code == 400
    assert api.patch(f"/api/entries/{e['id']}", json={"bundled_entry_ids": ["nope"]}).status_code == 404
    mine = new_entry(api)
    assert client_as(OTHER).post("/api/entries", json={"bundled_entry_ids": [mine["id"]]}).status_code == 404


# ---------- the calendar's loose ends and the Money screen ----------
def test_loose_ends_are_past_days_without_a_mark_and_late_money(api):
    new_entry(api, description="forgot", entry_date="2026-12-01")
    new_entry(api, description="late", amount=80, money_status="waiting", entry_date="2026-11-20", due_date="2026-11-27")
    new_entry(api, description="fine", amount=80, money_status="waiting", due_date="2026-12-20")
    new_entry(api, description="today", entry_date=TODAY)
    got = api.get("/api/attention").json()
    assert [r["description"] for r in got["past"]] == ["forgot"]
    assert [r["description"] for r in got["late"]] == ["late"]


def test_money_screen_who_owes_me_late_first_and_the_periods_numbers(api):
    cid = new_client(api)["id"]
    new_entry(api, client_id=cid, description="soon", amount=100, money_status="waiting", due_date="2026-12-10")
    new_entry(api, client_id=cid, description="late", amount=80, money_status="waiting",
              entry_date="2026-11-20", due_date="2026-11-27")
    new_entry(api, description="paid in Dec", amount=300, money_status="paid", paid_at="2026-12-02")
    new_entry(api, description="paid in Nov", amount=999, money_status="paid", paid_at="2026-11-30")
    api.post("/api/expenses", json={"store": "Home Depot", "amount": 84.5, "date": "2026-12-06"})
    api.post("/api/expenses", json={"store": "Gas", "amount": 40, "date": "2026-11-02"})
    m = api.get("/api/money", params={"start": "2026-12-01", "end": "2026-12-31"}).json()
    assert [r["description"] for r in m["owed"]] == ["late", "soon"]
    assert m["owed"][0]["client_phone"] == "555-0100"   # Remind: the message goes to this phone
    assert (m["owed_total"], m["late_total"]) == (180, 80)
    assert (m["earned"], m["spent"], m["expenses_count"]) == (300, 84.5, 1)
    assert [r["description"] for r in m["paid"]] == ["paid in Dec"]


def test_money_screen_checks_the_period(api):
    assert api.get("/api/money", params={"start": "2026-12-31", "end": "2026-12-01"}).status_code == 422
    assert api.get("/api/money", params={"start": "bad", "end": "2026-12-01"}).status_code == 422


# ---------- clients ----------
def test_clients_show_what_they_owe_and_if_it_is_late(api):
    ann, bob = new_client(api)["id"], new_client(api, "Bob")["id"]
    new_entry(api, client_id=ann, amount=100, money_status="waiting", due_date="2026-12-20")
    new_entry(api, client_id=ann, amount=50, money_status="waiting", due_date="2026-12-01")
    new_entry(api, client_id=bob, amount=70, money_status="paid")
    rows = {c["name"]: c for c in api.get("/api/clients").json()}
    assert (rows["Ann Lee"]["owes"], rows["Ann Lee"]["late"]) == (150, True)
    assert (rows["Bob"]["owes"], rows["Bob"]["late"]) == (0, False) and rows["Bob"]["last_used"]


def test_clients_show_the_late_part_and_the_planned_jobs(api):
    """The Clients tab's chips (owner, 2026-12-14): «Ожидаю оплаты», «Оплата просрочена», «Запланировано»."""
    ann, bob = new_client(api)["id"], new_client(api, "Bob")["id"]
    new_entry(api, client_id=ann, amount=100.25, money_status="waiting", due_date="2026-12-20")
    new_entry(api, client_id=ann, amount=50.5, money_status="waiting", due_date="2026-12-01")
    new_entry(api, client_id=ann, amount=30, money_status="none")
    new_entry(api, client_id=bob, amount=0, money_status="none")
    new_entry(api, client_id=bob, amount=0, money_status="none", entry_date="2026-12-30")
    rows = {c["name"]: c for c in api.get("/api/clients").json()}
    assert (rows["Ann Lee"]["owes"], rows["Ann Lee"]["owes_late"], rows["Ann Lee"]["scheduled"]) == (150.75, 50.5, 1)
    assert (rows["Bob"]["owes"], rows["Bob"]["owes_late"], rows["Bob"]["scheduled"]) == (0, 0, 2)


def test_client_create_change_and_delete_keeps_the_entries(api):
    assert api.post("/api/clients", json={"name": "  "}).status_code == 400
    c = new_client(api, preferred_language="es", addresses=[{"label": "Rental", "address": "9 Pine St"}])
    assert c["preferred_language"] == "es" and c["addresses"][0]["label"] == "Rental"
    same = api.post("/api/clients", json={"name": "Ann L.", "phone": "(555) 0100", "use_existing": True})
    assert same.status_code == 200 and same.json()["id"] == c["id"]
    assert api.patch(f"/api/clients/{c['id']}", json={"name": ""}).status_code == 400
    assert api.patch(f"/api/clients/{c['id']}", json={"phone": "555-0199"}).json()["phone"] == "555-0199"
    e = new_entry(api, client_id=c["id"], amount=10)
    assert api.delete(f"/api/clients/{c['id']}").status_code == 204
    assert api.get(f"/api/entries/{e['id']}").json()["client_name"] == ""   # the money record stays
    assert api.get(f"/api/clients/{c['id']}").status_code == 404
    assert client_as(OTHER).get("/api/clients").json() == []


def test_settings_and_the_signature_picture(api):
    assert api.patch("/api/settings", json={"name": "Bob's Repair", "app_language": "ru"}).json()["name"] == "Bob's Repair"
    assert api.get("/api/settings").json()["app_language"] == "ru"
    assert api.patch("/api/settings", json={"signature": "not a picture"}).status_code == 422
    ok = api.patch("/api/settings", json={"signature": "data:image/png;base64,AAAA"}).json()
    assert ok["signature"].startswith("data:image/png")
