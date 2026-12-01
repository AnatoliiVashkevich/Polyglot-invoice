"""Products and services cards (§10b, owner 2026-11-22): made quietly at Create, no question window.
Every new Product line becomes a card; Work when it has a price (owner, 2026-12-01: "if a price is typed, make the
card"), on invoices, estimates and tasks; "Bought for the client" lines never. Undo = delete the card."""
import ai
import main
from tests.test_api import api, client_as, fake, new_client, OTHER  # noqa: F401  (pytest fixtures)


def make(api, cid, lines, kind="invoice", **extra):
    r = api.post("/api/items", json={"kind": kind, "client_id": cid, "date": "2026-11-22", "lines": lines, **extra})
    assert r.status_code == 201, r.text
    return r.json()


DOOR = {"text": "Custom oak door", "qty": 1, "price": 150, "kind": "product"}
INSTALL = {"text": "Door installation", "qty": 1, "price": 300, "kind": "work"}
SCREWS = {"text": "Screws, Home Depot", "qty": 1, "price": 46, "kind": "material"}


def test_a_new_product_becomes_a_card_once(api):
    cid = new_client(api)["id"]
    first = make(api, cid, [DOOR, SCREWS])
    assert [(c["name"], c["kind"]) for c in first["catalog_added"]] == [("Custom oak door", "product")]
    cards = api.get("/api/catalog").json()
    assert [(c["name"], c["price"]) for c in cards] == [("Custom oak door", 150)]
    # the same name again (any spacing / case): no second card
    again = make(api, cid, [{**DOOR, "text": "custom  OAK door", "price": 170}])
    assert again["catalog_added"] == [] and len(api.get("/api/catalog").json()) == 1


def test_work_with_a_price_becomes_a_card_at_once_without_a_price_it_does_not(api):
    cid = new_client(api)["id"]
    added = make(api, cid, [INSTALL, {"text": "Look at the leak", "qty": 1, "price": 0, "kind": "work"}])["catalog_added"]
    assert [(c["name"], c["kind"]) for c in added] == [("Door installation", "work")]
    assert make(api, cid, [{**INSTALL, "text": "door  INSTALLATION"}])["catalog_added"] == []   # no second card


def test_the_same_job_through_its_stages_makes_one_card(api):
    """estimate -> task -> invoice with the same line: the card is made once, at the first stage."""
    cid = new_client(api)["id"]
    est = make(api, cid, [INSTALL], kind="estimate")
    assert [c["name"] for c in est["catalog_added"]] == ["Door installation"]
    task = api.post("/api/items", json={"kind": "task", "client_id": cid, "date": "2026-11-23", "from_item_id": est["id"]}).json()
    inv = make(api, cid, [INSTALL], from_item_id=task["id"])
    assert task["catalog_added"] == [] and inv["catalog_added"] == [] and len(api.get("/api/catalog").json()) == 1


def test_bought_for_the_client_never_makes_a_card(api):
    cid = new_client(api)["id"]
    make(api, cid, [SCREWS])
    assert make(api, cid, [SCREWS])["catalog_added"] == []


def test_undo_edit_and_add_by_hand(api):
    cid = new_client(api)["id"]
    card = make(api, cid, [DOOR])["catalog_added"][0]
    assert api.delete(f"/api/catalog/{card['id']}").status_code == 204       # "Undo"
    assert api.get("/api/catalog").json() == []
    r = api.post("/api/catalog", json={"name": "Faucet install", "price": 120})
    assert r.status_code == 201 and r.json()["kind"] == "work"
    assert api.post("/api/catalog", json={"name": " faucet INSTALL ", "price": 1}).status_code == 409
    other = api.post("/api/catalog", json={"name": "Shampoo", "kind": "product", "price": 20}).json()
    assert api.patch(f"/api/catalog/{other['id']}", json={"name": "Faucet install"}).status_code == 409
    assert api.patch(f"/api/catalog/{other['id']}", json={"price": 25}).json()["price"] == 25
    assert [c["name"] for c in api.get("/api/catalog").json()] == ["Faucet install", "Shampoo"]   # by name


def test_cards_are_private(api):
    card = api.post("/api/catalog", json={"name": "Faucet install", "price": 120}).json()
    them = client_as(OTHER)
    assert them.get("/api/catalog").json() == []
    assert them.patch(f"/api/catalog/{card['id']}", json={"price": 1}).status_code == 404
    assert them.delete(f"/api/catalog/{card['id']}").status_code == 404


def test_a_task_with_prices_makes_cards_a_note_never(api):
    cid = new_client(api)["id"]
    r = api.post("/api/items", json={"kind": "task", "client_id": cid, "date": "2026-11-22", "title": "Door job",
                                     "lines": [DOOR, {"text": "Measure the doorway", "qty": 1, "price": 0, "kind": "work"}]}).json()
    assert [c["name"] for c in r["catalog_added"]] == ["Custom oak door"]   # the work without a price: no card
    n = api.post("/api/items", json={"kind": "note", "date": "2026-11-22", "title": "Buy screws", "lines": [INSTALL]}).json()
    assert n.get("catalog_added", []) == [] and len(api.get("/api/catalog").json()) == 1


def test_the_ai_keeps_its_three_kinds():
    lines = ai.clean_lines([{"text": "Door installation", "price": 300, "kind": "work"},
                            {"text": "Home Depot", "price": 46, "kind": "material"},
                            {"text": "Custom cabinet", "price": 400, "kind": "product"},
                            {"text": "Odd", "price": 1, "kind": "something"}])
    assert [x["kind"] for x in lines] == ["work", "material", "product", "work"]
    assert '"product" = the person\'s OWN item' in ai.LINES_RULES and '"Home Depot 46"' in ai.LINES_RULES


def test_a_problem_with_the_cards_never_fails_the_invoice(api, fake, monkeypatch):
    """The owner got a 500 and then "number already used": the invoice was saved, the cards table was missing."""
    def broken(*a, **k):
        raise RuntimeError("Could not find the table 'public.catalog'")
    monkeypatch.setattr(main, "_new_cards", broken)
    r = api.post("/api/items", json={"kind": "invoice", "client_id": new_client(api)["id"], "date": "2026-11-22", "lines": [DOOR]})
    assert r.status_code == 201 and r.json()["catalog_added"] == [] and r.json()["number"] == "INV-0001"


def test_a_card_with_a_description_fills_both_and_is_not_saved_again(api):
    """Name, description, price (owner, 2026-11-22): picked on an invoice the line reads "Name, description"."""
    card = api.post("/api/catalog", json={"name": "Faucet install", "description": "  old one removed ", "price": 120}).json()
    assert card["description"] == "old one removed"
    assert main.card_line(card) == "Faucet install, old one removed" and main.card_line({"name": "Door"}) == "Door"
    cid = new_client(api)["id"]
    line = {"text": "Faucet install, old one removed", "qty": 1, "price": 120, "kind": "product"}
    assert make(api, cid, [line])["catalog_added"] == []
    assert api.patch(f"/api/catalog/{card['id']}", json={"description": " new "}).json()["description"] == "new"


def test_a_product_card_keeps_its_purchase_price_and_the_line_carries_it(api):
    card = api.post("/api/catalog", json={"name": "Oak cabinet", "kind": "product", "price": 400, "cost": 250}).json()
    assert card["cost"] == 250
    assert api.patch(f"/api/catalog/{card['id']}", json={"cost": 260}).json()["cost"] == 260
    cid = new_client(api)["id"]
    inv = make(api, cid, [{"text": "Oak cabinet", "qty": 2, "price": 400, "kind": "product", "cost": 260}])
    assert inv["lines"][0]["cost"] == 260
    api.patch(f"/api/items/{inv['id']}", json={"status": "paid", "paid_date": "2026-11-22"})
    m = api.get("/api/money", params={"start": "2026-11-01", "end": "2026-11-30"}).json()
    assert (m["products_sold"], m["products_cost"], m["products_profit"]) == (800, 520, 280)
