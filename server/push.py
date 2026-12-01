"""push.py - reminders sent by the server to the web version (owner, 2026-12-01).

The iPhone app schedules its own reminders on the phone. A website can't: the server sends them ("web push").
    1. The site (added to the iPhone's Home Screen) asks to allow notifications and sends its "address" here
       (POST /api/push/subscribe) -> table push_subscriptions.
    2. Every 30 seconds the server looks for tasks and notes whose reminder time has come (reminder_minutes before
       the date + time, in APP_TIMEZONE; no time = 9:00) and sends each one once (table reminders_sent).
    3. POST /api/push/test sends a test notification at once ("Send a test" in Settings).
Keys: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (server/.env or the host's settings; make them once with
`python push.py keys`). Without them nothing is sent and the site says reminders are off.
On a free host the server sleeps when nobody uses the app: reminders then come when it wakes (a paid plan or a
pinger keeps it awake).
"""
import asyncio
import base64
import json
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import auth
import database as db

log = logging.getLogger("polyglot")
router = APIRouter(prefix="/api/push")
EVERY_SECONDS = 30
LATE_LIMIT = timedelta(minutes=15)   # a reminder missed by more than this (server asleep) is skipped, not sent late


def public_key() -> str:
    return os.getenv("VAPID_PUBLIC_KEY", "").strip()


def enabled() -> bool:
    return bool(public_key() and os.getenv("VAPID_PRIVATE_KEY", "").strip())


def _subject() -> str:
    web = os.getenv("WEB_URL", "").strip()
    return os.getenv("VAPID_SUBJECT", "").strip() or (web if web.startswith("https://") else "mailto:push@polyglot-invoice.app")


# ---------- when a reminder is due (pure, tested) ----------
def fire_at(item: dict, tz=db.APP_TZ) -> datetime | None:
    """The moment the reminder of this task / note goes off (UTC), or None (no reminder, done, a bill)."""
    minutes = item.get("reminder_minutes")
    if not minutes or item.get("status") == "done" or item.get("kind") not in ("task", "note"):
        return None
    h, m = (item.get("time") or "09:00").split(":")[:2]
    y, mo, d = (int(x) for x in item["date"].split("-"))
    start = datetime(y, mo, d, int(h), int(m), tzinfo=tz)
    return (start - timedelta(minutes=int(minutes))).astimezone(timezone.utc)


def due(items: list[dict], now: datetime, tz=db.APP_TZ) -> list[tuple[dict, datetime]]:
    """The reminders to send now: their moment has come, but not more than LATE_LIMIT ago."""
    out = []
    for it in items:
        at = fire_at(it, tz)
        if at and now - LATE_LIMIT < at <= now:
            out.append((it, at))
    return out


def message(item: dict, client_name: str = "") -> dict:
    """What the notification says: the job, then the time and the client. Tapping it opens the job."""
    when = item.get("time") or ""
    body = " · ".join(x for x in (when, client_name) if x) or "Reminder"
    return {"title": f"⏰ {item.get('title') or 'Task'}", "body": body, "url": f"/job/{item['id']}"}


# ---------- the stored subscriptions and what was sent (Supabase) ----------
class Store:
    """The few database calls web push needs (tests swap in a fake)."""

    def subscriptions(self, owner: str) -> list[dict]:
        return db.supabase.table("push_subscriptions").select("*").eq("owner_id", owner).execute().data or []

    def add(self, owner: str, endpoint: str, p256dh: str, key: str) -> None:
        db.supabase.table("push_subscriptions").delete().eq("endpoint", endpoint).execute()   # a phone moves to another login
        db.supabase.table("push_subscriptions").insert({"owner_id": owner, "endpoint": endpoint, "p256dh": p256dh,
                                                        "auth": key}).execute()

    def remove(self, endpoint: str, owner: str | None = None) -> None:
        q = db.supabase.table("push_subscriptions").delete().eq("endpoint", endpoint)
        (q.eq("owner_id", owner) if owner else q).execute()

    def items_with_reminders(self, first: str, last: str) -> list[dict]:
        return (db.supabase.table("items").select("id,owner_id,kind,status,title,date,time,reminder_minutes,client_id")
                .gte("date", first).lte("date", last).neq("status", "done").execute().data or [])

    def owners_with_subscriptions(self) -> set[str]:
        return {r["owner_id"] for r in db.supabase.table("push_subscriptions").select("owner_id").execute().data or []}

    def was_sent(self, item_id: str, at: datetime) -> bool:
        return bool(db.supabase.table("reminders_sent").select("item_id").eq("item_id", item_id)
                    .eq("fire_at", at.isoformat()).execute().data)

    def mark_sent(self, item_id: str, at: datetime) -> None:
        db.supabase.table("reminders_sent").insert({"item_id": item_id, "fire_at": at.isoformat()}).execute()

    def client_name(self, client_id: str | None) -> str:
        if not client_id:
            return ""
        rows = db.supabase.table("clients").select("name").eq("id", client_id).execute().data
        return rows[0]["name"] if rows else ""


store = Store()


def _send(sub: dict, payload: dict) -> bool:
    """One notification to one phone. False = that subscription is gone (the phone turned it off): forget it."""
    from pywebpush import WebPushException, webpush   # only when sending: tests never need it
    try:
        webpush(subscription_info={"endpoint": sub["endpoint"], "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]}},
                data=json.dumps(payload), vapid_private_key=os.getenv("VAPID_PRIVATE_KEY", "").strip(),
                vapid_claims={"sub": _subject()}, ttl=3600)
        return True
    except WebPushException as e:
        status = getattr(e.response, "status_code", 0)
        if status in (404, 410):
            return False
        log.warning("Web push failed (%s): %s", status, e)
        return True


def send_to(owner: str, payload: dict) -> int:
    """Send to every phone of this login; returns how many got it."""
    sent = 0
    for sub in store.subscriptions(owner):
        if _send(sub, payload):
            sent += 1
        else:
            store.remove(sub["endpoint"])
    return sent


def send_due(now: datetime | None = None) -> int:
    """One round: send every reminder whose time has come (once). Returns how many reminders went out."""
    now = now or datetime.now(timezone.utc)
    owners = store.owners_with_subscriptions()
    if not owners:
        return 0
    today = now.astimezone(db.APP_TZ).date()
    items = [i for i in store.items_with_reminders(str(today - timedelta(days=1)), str(today + timedelta(days=2)))
             if i["owner_id"] in owners and i.get("reminder_minutes")]
    count = 0
    for item, at in due(items, now):
        if store.was_sent(item["id"], at):
            continue
        store.mark_sent(item["id"], at)   # first, so a slow send never sends it twice
        send_to(item["owner_id"], message(item, store.client_name(item.get("client_id"))))
        count += 1
    return count


async def _loop():
    while True:
        try:
            await asyncio.to_thread(send_due)
        except Exception:
            log.exception("Reminder round failed")
        await asyncio.sleep(EVERY_SECONDS)


@asynccontextmanager
async def lifespan(_app):
    """Starts the reminder rounds with the server (only when the keys are set)."""
    task = asyncio.create_task(_loop()) if enabled() else None
    yield
    if task:
        task.cancel()


# ---------- the site's calls ----------
class Keys(BaseModel):
    p256dh: str = Field(..., min_length=1, max_length=500)
    auth: str = Field(..., min_length=1, max_length=500)


class Subscription(BaseModel):
    endpoint: str = Field(..., min_length=10, max_length=2000)
    keys: Keys


class Endpoint(BaseModel):
    endpoint: str = Field(..., min_length=10, max_length=2000)


@router.get("/key")
def get_key():
    """The server's public key the site needs to subscribe ("" = reminders are off on this server)."""
    return {"key": public_key() if enabled() else ""}


@router.post("/subscribe")
def subscribe(body: Subscription, uid: str = Depends(auth.current_user)):
    if not body.endpoint.startswith("https://"):
        raise HTTPException(400, "Unknown notification address.")
    store.add(uid, body.endpoint, body.keys.p256dh, body.keys.auth)
    return {"status": "on"}


@router.post("/unsubscribe")
def unsubscribe(body: Endpoint, uid: str = Depends(auth.current_user)):
    store.remove(body.endpoint, uid)
    return {"status": "off"}


@router.post("/test")
def test(uid: str = Depends(auth.current_user)):
    """Settings > Send a test: a notification right now to every phone of this login."""
    if not enabled():
        raise HTTPException(503, "Reminders are not set up on the server yet.")
    sent = send_to(uid, {"title": "⏰ Polyglot Invoice", "body": "Reminders work on this phone.", "url": "/"})
    if not sent:
        raise HTTPException(400, "This phone is not signed up for reminders yet. Tap Turn on first.")
    return {"sent": sent}


def _make_keys() -> tuple[str, str]:
    """A new pair: (public for the site, private for the server), both base64url."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    key = ec.generate_private_key(ec.SECP256R1())
    raw_public = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    der = key.private_bytes(serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()   # noqa: E731
    return b64(raw_public), b64(der)


if __name__ == "__main__":   # python push.py keys -> prints the two lines to put in server/.env
    pub, priv = _make_keys()
    print(f"VAPID_PUBLIC_KEY={pub}\nVAPID_PRIVATE_KEY={priv}")
