"""Tidying a client's info before an invoice (owner, 2026-12-03): plain rules + the free US address checker (faked)."""
from fastapi.testclient import TestClient

import auth
import main
import tidy


def test_names_phones_emails():
    assert tidy.tidy_name("anna smith") == "Anna Smith"
    assert tidy.tidy_name("ANNA SMITH-JONES") == "Anna Smith-Jones"
    assert tidy.tidy_name("Ann McDonald") == "Ann McDonald"   # already mixed case: left as typed
    assert tidy.tidy_phone("5615550101") == "(561) 555-0101"
    assert tidy.tidy_phone("+1 561.555.0101") == "(561) 555-0101"
    assert tidy.tidy_phone("call me") == "call me" and tidy.tidy_phone("12345") == "12345"
    assert tidy.tidy_email("  Anna@Mail.COM ") == "anna@mail.com"


def test_the_official_address_is_made_readable():
    assert tidy.format_census("123 MAIN ST, BOCA RATON, FL, 33431") == "123 Main St, Boca Raton, FL 33431"
    assert tidy.format_census("4600 N OCEAN DR, LAUDERDALE BY THE SEA, FL, 33308") == "4600 N Ocean Dr, Lauderdale By The Sea, FL 33308"


def test_suggestions_only_for_what_changes_and_nothing_guessed():
    client = {"name": "anna smith", "phone": "(561) 555-0101", "email": "anna@mail.com", "address": "123 main st boca raton"}
    r = tidy.suggestions(client, lookup=lambda a: "123 Main St, Boca Raton, FL 33431")
    assert [f["field"] for f in r["fixes"]] == ["name", "address"] and r["address_checked"]
    assert r["fixes"][1] == {"field": "address", "before": "123 main st boca raton", "after": "123 Main St, Boca Raton, FL 33431"}
    not_found = tidy.suggestions(client, lookup=lambda a: None)
    assert [f["field"] for f in not_found["fixes"]] == ["name"] and not not_found["address_checked"]   # "check the address"
    tidy_one = {"name": "Anna Smith", "phone": "(561) 555-0101", "email": "a@b.co", "address": "123 Main St, Boca Raton, FL 33431"}
    assert tidy.suggestions(tidy_one, lookup=lambda a: "123 Main St, Boca Raton, FL 33431") == {"fixes": [], "address_checked": True}


def test_the_endpoint(monkeypatch):
    monkeypatch.setattr(tidy, "census_lookup", lambda a, timeout=6.0: None)
    main.app.dependency_overrides[auth.current_user] = lambda: "me"
    try:
        r = TestClient(main.app).post("/api/clients/tidy", json={"name": "bob lee", "phone": "", "email": "", "address": ""})
        assert r.status_code == 200 and r.json() == {"fixes": [{"field": "name", "before": "bob lee", "after": "Bob Lee"}], "address_checked": True}
    finally:
        main.app.dependency_overrides.clear()
