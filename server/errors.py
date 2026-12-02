"""Errors from the app to our server (2026-12-02, owner: "logging is very useful for debugging").

The web app sends its errors here by itself (`web/src/lib/error-report.ts`), so a problem on a user's phone can be
seen without asking them for logs. No private data: emails and phone-like numbers are blanked out before saving, the
page address is kept without its query, and only the login's id (not its email) is stored. Rows older than 30 days
are removed.

Read the newest ones (Claude, from the PC):   venv\\Scripts\\python errors.py recent [how many]
"""
import logging
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field

import auth
import database as db

log = logging.getLogger("app-errors")
router = APIRouter()

KEEP_DAYS = 30
PER_MINUTE = 30   # one phone or login can't flood the table

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
NUMBER = re.compile(r"\+?\d[\d\s().-]{6,}\d")   # phone numbers (7+ digits)


def scrub(text: str) -> str:
    """Emails and phone-like numbers → '…' (an error text can carry what the user typed)."""
    return NUMBER.sub("…", EMAIL.sub("…", text or ""))


class Report(BaseModel):
    message: str = Field(..., max_length=2000)
    stack: str = Field("", max_length=6000)
    kind: Literal["error", "rejection", "console", "crash"] = "error"
    page: str = Field("", max_length=500)       # the screen's address, e.g. /new-invoice
    agent: str = Field("", max_length=400)      # the phone / browser


class Store:
    """The database calls (tests swap in a fake)."""

    def add(self, row: dict) -> None:
        db.supabase.table("client_errors").insert(row).execute()

    def prune(self, before: datetime) -> None:
        db.supabase.table("client_errors").delete().lt("at", before.isoformat()).execute()

    def recent(self, limit: int) -> list[dict]:
        return (db.supabase.table("client_errors").select("*").order("at", desc=True).limit(limit).execute().data
                or [])


store = Store()
_sent: dict[str, list[float]] = {}
_last_prune = 0.0


def _user_or_none(authorization: str | None) -> str | None:
    try:
        return auth.current_user(authorization) if authorization else None
    except HTTPException:
        return None   # signed out or expired: the error still counts


def _too_many(key: str, now: float) -> bool:
    times = [t for t in _sent.get(key, []) if now - t < 60]
    times.append(now)
    _sent[key] = times
    if len(_sent) > 5000:
        _sent.clear()
    return len(times) > PER_MINUTE


@router.post("/api/errors", status_code=204)
def report_error(body: Report, request: Request, authorization: str | None = Header(None)):
    global _last_prune
    uid = _user_or_none(authorization)
    now = time.time()
    if _too_many(uid or (request.client.host if request.client else "?"), now):
        return None
    row = {
        "user_id": uid,
        "kind": body.kind,
        "message": scrub(body.message)[:2000],
        "stack": scrub(body.stack)[:6000],
        "page": body.page.split("?")[0].split("#")[0][:500],
        "agent": body.agent[:400],
    }
    log.warning("app error (%s) %s: %s", row["kind"], row["page"], row["message"][:300])
    try:
        store.add(row)
        if now - _last_prune > 3600:
            _last_prune = now
            store.prune(datetime.now(timezone.utc) - timedelta(days=KEEP_DAYS))
    except Exception:
        log.exception("could not save an app error")   # the table is missing until schema.sql is run
    return None


if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "recent":
    for r in reversed(store.recent(int(sys.argv[2]) if len(sys.argv) > 2 else 30)):
        print(f"{r['at'][:19]}  {r['kind']:<9} {r['page'] or '-'}  user={str(r.get('user_id') or '-')[:8]}")
        print(f"    {r['message']}")
        if r.get("stack"):
            print("    " + r["stack"][:800].replace("\n", "\n    "))
        print(f"    {r['agent'][:120]}")
