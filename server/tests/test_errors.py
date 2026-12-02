"""Errors from the app (errors.py, 2026-12-02): saved without private data, signed in or not, never a flood."""
from datetime import datetime

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

import errors
import main


class FakeStore:
    def __init__(self):
        self.rows: list[dict] = []
        self.pruned: list[datetime] = []

    def add(self, row):
        self.rows.append(row)

    def prune(self, before):
        self.pruned.append(before)

    def recent(self, limit):
        return self.rows[-limit:]


@pytest.fixture
def app_errors(monkeypatch):
    store = FakeStore()
    monkeypatch.setattr(errors, "store", store)
    monkeypatch.setattr(errors, "_sent", {})
    monkeypatch.setattr(errors, "_last_prune", 0.0)

    def who(authorization):
        if authorization == "Bearer good":
            return "user-1"
        raise HTTPException(401, "expired")

    monkeypatch.setattr(errors.auth, "current_user", who)
    return store, TestClient(main.app)


def test_an_error_is_saved_without_emails_phones_or_the_query(app_errors):
    store, web = app_errors
    r = web.post("/api/errors", headers={"Authorization": "Bearer good"}, json={
        "message": "Could not save ann@example.com, call +1 (561) 555-0101",
        "stack": "at save (main.js:10:5) for 5615550101",
        "kind": "rejection",
        "page": "/new-invoice?client=Ann#lines",
        "agent": "iPhone Safari",
    })
    assert r.status_code == 204
    row = store.rows[0]
    assert row["user_id"] == "user-1" and row["kind"] == "rejection" and row["page"] == "/new-invoice"
    assert "ann@example.com" not in row["message"] and "555" not in row["message"]
    assert row["message"] == "Could not save …, call …"
    assert "5615550101" not in row["stack"] and "main.js:10:5" in row["stack"]   # code places stay readable
    assert store.pruned   # old rows are cleaned now and then


def test_signed_out_or_expired_still_counts_but_no_flood(app_errors):
    store, web = app_errors
    assert web.post("/api/errors", json={"message": "boom"}).status_code == 204
    assert web.post("/api/errors", headers={"Authorization": "Bearer old"}, json={"message": "boom"}).status_code == 204
    assert [r["user_id"] for r in store.rows] == [None, None]
    for _ in range(errors.PER_MINUTE + 5):
        web.post("/api/errors", json={"message": "again"})
    assert len(store.rows) == errors.PER_MINUTE   # the rest of the minute is dropped


def test_bad_reports_are_refused_and_a_missing_table_breaks_nothing(app_errors, monkeypatch):
    store, web = app_errors
    assert web.post("/api/errors", json={"message": "x" * 3000}).status_code == 422
    assert web.post("/api/errors", json={"message": "x", "kind": "anything"}).status_code == 422

    def no_table(row):
        raise RuntimeError("relation client_errors does not exist")

    monkeypatch.setattr(store, "add", no_table)
    assert web.post("/api/errors", json={"message": "still fine"}).status_code == 204
