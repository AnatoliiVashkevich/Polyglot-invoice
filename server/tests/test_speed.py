"""A screen's database reads go at the same time (owner, 2026-12-12: "нажимаю на вкладку… опять довольно долго
жду"). Each read is a trip to Supabase: Money made 5 in a row and read the clients twice."""
import threading

from tests.test_api import api, fake, new_client, new_entry  # noqa: F401  (pytest fixtures)


def reads_at_once(monkeypatch, fake, n):
    """Each read waits until n reads are running together (it fails after 2 s): they must overlap."""
    tables, meet, real = [], threading.Barrier(n, timeout=2), type(fake).list_rows

    def list_rows(table, owner, **kw):
        tables.append(table)
        meet.wait()
        return real(fake, table, owner, **kw)
    monkeypatch.setattr(fake, "list_rows", list_rows)
    return tables


def test_money_reads_its_four_lists_at_once_and_the_clients_once(api, fake, monkeypatch):
    new_client(api)
    tables = reads_at_once(monkeypatch, fake, 4)
    r = api.get("/api/money?start=2026-12-01&end=2026-12-31")
    assert r.status_code == 200 and sorted(tables) == ["clients", "entries", "entries", "expenses"]


def test_the_calendar_and_the_lists_read_at_once(api, fake, monkeypatch):
    new_client(api)
    for path, n in [("/api/attention", 3), ("/api/entries?start=2026-12-01&end=2026-12-31", 2), ("/api/clients", 2),
                    ("/api/expenses", 2)]:
        tables = reads_at_once(monkeypatch, fake, n)
        assert api.get(path).status_code == 200 and tables.count("clients") == 1, path


def test_an_entry_opens_with_one_trip_and_a_missing_one_still_says_so(api, fake, monkeypatch):
    entry = new_entry(api, client_id=new_client(api)["id"])
    meet = threading.Barrier(2, timeout=2)   # the entry and the clients are read together
    get_row, list_rows = type(fake).get_row, type(fake).list_rows
    monkeypatch.setattr(fake, "get_row", lambda *a: (meet.wait(), get_row(fake, *a))[1])
    monkeypatch.setattr(fake, "list_rows", lambda *a, **kw: (meet.wait(), list_rows(fake, *a, **kw))[1])
    shown = api.get(f"/api/entries/{entry['id']}").json()
    assert shown["client_name"] == "Ann Lee" and shown["description"] == "Fixed the door"
    assert api.get("/api/entries/no-such-entry").status_code == 404
