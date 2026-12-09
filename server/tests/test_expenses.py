"""Expenses: receipts added by hand or from a photo (the photo itself: test_receipts.py)."""
from tests.test_api import api, client_as, fake, new_client, OTHER  # noqa: F401  (pytest fixtures)


def test_add_list_change_and_delete_an_expense(api):
    cid = new_client(api)["id"]
    r = api.post("/api/expenses", json={"description": "Tile", "amount": 120.5, "client_id": cid})
    assert r.status_code == 201 and r.json()["date"] == "2026-12-08"
    eid = r.json()["id"]
    api.post("/api/expenses", json={"description": "Gas", "amount": 40, "date": "2026-10-02"})
    dec = api.get("/api/expenses", params={"start": "2026-12-01", "end": "2026-12-31"}).json()
    assert [(e["description"], e["client_name"]) for e in dec] == [("Tile", "Ann Lee")]
    assert api.patch(f"/api/expenses/{eid}", json={"amount": 99}).json()["amount"] == 99
    assert api.delete(f"/api/expenses/{eid}").status_code == 204
    assert api.patch(f"/api/expenses/{eid}", json={"amount": 1}).status_code == 404


def test_expenses_check_their_links_amounts_and_owner(api):
    assert api.post("/api/expenses", json={"amount": 5, "client_id": "nope"}).status_code == 404
    assert api.post("/api/expenses", json={"amount": -5}).status_code == 422
    assert api.get("/api/expenses", params={"start": "bad"}).status_code == 422
    eid = api.post("/api/expenses", json={"amount": 5}).json()["id"]
    assert api.patch(f"/api/expenses/{eid}", json={"client_id": "nope"}).status_code == 404
    assert client_as(OTHER).delete(f"/api/expenses/{eid}").status_code == 404
    assert client_as(OTHER).get("/api/expenses").json() == []


def test_the_same_receipt_twice_is_noticed(api):
    api.post("/api/expenses", json={"store": "Home Depot", "amount": 86.43, "date": "2026-12-06"})
    near = api.get("/api/expenses/similar", params={"amount": 86.43, "date": "2026-12-08"}).json()
    assert [x["store"] for x in near] == ["Home Depot"]
    assert api.get("/api/expenses/similar", params={"amount": 86.43, "date": "2026-12-20"}).json() == []
    assert api.get("/api/expenses/similar", params={"amount": 1, "date": "bad"}).status_code == 422
