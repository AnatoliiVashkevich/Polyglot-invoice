"""Reminders to the web version (push.py, owner 2026-12-01): when they are due, sent once, to the right login's
phones; subscribing; the test button. A fake store and a fake sender: no network, no database."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

import auth
import main
import push

NY = ZoneInfo("America/New_York")


def task(**kw):
    return {"id": "t1", "owner_id": "me", "kind": "task", "status": "created", "title": "Mount TV",
            "date": "2026-12-01", "time": "14:00", "reminder_minutes": 60, "client_id": "c1", **kw}


def at_ny(h, m=0):
    return datetime(2026, 12, 1, h, m, tzinfo=NY).astimezone(timezone.utc)


def test_the_reminder_goes_off_the_chosen_minutes_before_the_start():
    assert push.fire_at(task(), NY) == at_ny(13)
    assert push.fire_at(task(time="", reminder_minutes=30), NY) == at_ny(8, 30)   # no time = 9:00
    assert push.fire_at(task(reminder_minutes=None), NY) is None
    assert push.fire_at(task(status="done"), NY) is None
    assert push.fire_at(task(kind="invoice"), NY) is None
    assert push.fire_at(task(kind="note", reminder_minutes=1440), NY) == at_ny(14) - timedelta(days=1)


def test_due_now_but_not_long_missed():
    items = [task(), task(id="t2", time="16:00")]
    assert [i["id"] for i, _ in push.due(items, at_ny(13, 0), NY)] == ["t1"]
    assert [i["id"] for i, _ in push.due(items, at_ny(13, 10), NY)] == ["t1"]   # a few minutes late: still sent
    assert push.due(items, at_ny(13, 30), NY) == []                            # the server slept too long: skipped
    assert push.due(items, at_ny(12, 59), NY) == []                            # not yet


def test_the_notification_says_the_job_the_time_and_the_client():
    assert push.message(task(), "Ann Lee") == {"title": "⏰ Mount TV", "body": "14:00 · Ann Lee", "url": "/job/t1"}


class FakeStore:
    def __init__(self, items):
        self.items, self.subs, self.sent = items, [], set()

    def subscriptions(self, owner):
        return [s for s in self.subs if s["owner_id"] == owner]

    def add(self, owner, endpoint, p256dh, key):
        self.subs = [s for s in self.subs if s["endpoint"] != endpoint] + [
            {"owner_id": owner, "endpoint": endpoint, "p256dh": p256dh, "auth": key}]

    def remove(self, endpoint, owner=None):
        self.subs = [s for s in self.subs if not (s["endpoint"] == endpoint and (owner is None or s["owner_id"] == owner))]

    def items_with_reminders(self, first, last):
        return [i for i in self.items if first <= i["date"] <= last]

    def owners_with_subscriptions(self):
        return {s["owner_id"] for s in self.subs}

    def was_sent(self, item_id, at):
        return (item_id, at) in self.sent

    def mark_sent(self, item_id, at):
        self.sent.add((item_id, at))

    def client_name(self, client_id):
        return "Ann Lee" if client_id == "c1" else ""


@pytest.fixture
def fake_push(monkeypatch):
    store = FakeStore([task(), task(id="t9", owner_id="someone-else")])
    sent = []
    monkeypatch.setattr(push, "store", store)
    monkeypatch.setattr(push, "_send", lambda sub, payload: sent.append((sub["endpoint"], payload["title"])) or sub["endpoint"] != "https://gone")
    monkeypatch.setattr(push.db, "APP_TZ", NY)
    return store, sent


def test_each_reminder_is_sent_once_and_only_to_its_owners_phones(fake_push):
    store, sent = fake_push
    store.add("me", "https://phone-1", "k", "a")
    store.add("me", "https://phone-2", "k", "a")
    assert push.send_due(at_ny(13, 1)) == 1
    assert sorted(sent) == [("https://phone-1", "⏰ Mount TV"), ("https://phone-2", "⏰ Mount TV")]
    assert push.send_due(at_ny(13, 2)) == 0 and len(sent) == 2   # never twice
    # someone else's task: they have no phone signed up, so nothing goes anywhere
    assert all(e.startswith("https://phone") for e, _ in sent)


def test_a_phone_that_turned_notifications_off_is_forgotten(fake_push):
    store, sent = fake_push
    store.add("me", "https://gone", "k", "a")
    push.send_due(at_ny(13, 1))
    assert store.subs == []


@pytest.fixture
def web(fake_push, monkeypatch):
    main.app.dependency_overrides[auth.current_user] = lambda: "me"
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


def test_the_site_subscribes_unsubscribes_and_sends_a_test(web, fake_push, monkeypatch):
    store, sent = fake_push
    assert web.get("/api/push/key").json() == {"key": ""}   # no keys on the server: reminders are off
    assert web.post("/api/push/test").status_code == 503
    monkeypatch.setenv("VAPID_PUBLIC_KEY", "pub")
    monkeypatch.setenv("VAPID_PRIVATE_KEY", "priv")
    assert web.get("/api/push/key").json() == {"key": "pub"}
    assert web.post("/api/push/test").status_code == 400   # this login has no phone signed up yet
    sub = {"endpoint": "https://push.example/abc", "keys": {"p256dh": "k", "auth": "a"}}
    assert web.post("/api/push/subscribe", json=sub).json() == {"status": "on"}
    assert web.post("/api/push/subscribe", json={**sub, "endpoint": "http://not-safe/x"}).status_code == 400
    assert web.post("/api/push/test").json() == {"sent": 1}
    assert web.post("/api/push/unsubscribe", json={"endpoint": sub["endpoint"]}).json() == {"status": "off"}
    assert store.subs == []


def test_the_keys_are_a_matching_pair():
    pub, priv = push._make_keys()
    import base64
    raw = base64.urlsafe_b64decode(pub + "=" * (-len(pub) % 4))
    assert len(raw) == 65 and raw[0] == 4   # the browser's format: an uncompressed P-256 point
    assert priv and pub != priv
