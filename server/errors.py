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
import traceback
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse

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


def _save(row: dict) -> None:
    global _last_prune
    try:
        store.add(row)
        now = time.time()
        if now - _last_prune > 3600:
            _last_prune = now
            store.prune(datetime.now(timezone.utc) - timedelta(days=KEEP_DAYS))
    except Exception:
        log.exception("could not save an error")   # the table is missing until schema.sql is run


@router.post("/api/errors", status_code=204)
def report_error(body: Report, request: Request, authorization: str | None = Header(None)):
    uid = _user_or_none(authorization)
    if _too_many(uid or (request.client.host if request.client else "?"), time.time()):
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
    _save(row)
    return None


# ---------- crashes on the server (2026-12-09) ----------
# PostgREST / Postgres: no such table or column = the database is behind the code (schema.sql not run yet)
DB_BEHIND = {"PGRST205", "PGRST204", "42P01", "42703"}


def problem_text(exc: Exception) -> str:
    """What the app shows for a crash (the app translates it)."""
    if getattr(exc, "code", None) in DB_BEHIND:
        return "The database is not updated yet. Run server/schema.sql in Supabase."
    return "Something went wrong on the server. Try again in a minute."


def save_server_error(path: str, exc: Exception) -> None:
    """A crash is kept like the app's own errors (kind "server"), so `errors.py recent` shows it too."""
    if _too_many("server", time.time()):
        return
    _save({"user_id": None, "kind": "server", "message": scrub(f"{type(exc).__name__}: {exc}")[:2000],
           "stack": scrub("".join(traceback.format_exception(exc)))[-6000:], "page": path[:500], "agent": "server"})


class CatchServerErrors:
    """A crash in a route still answers through CORS, as JSON the app can show. FastAPI's own 500 has no CORS
    header, so the browser hid it and the site said "No connection to the server" (2026-12-09).
    main.py adds it BEFORE CORSMiddleware: the middleware added last is the outer one."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = False

        async def watched(message):
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, receive, watched)
        except Exception as exc:
            if started:   # part of the answer (a stream) already went out: nothing else can be sent
                raise
            log.exception("server error on %s", scope.get("path", ""))
            await run_in_threadpool(save_server_error, scope.get("path", ""), exc)
            await JSONResponse({"detail": problem_text(exc)}, status_code=500)(scope, receive, send)


if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "recent":
    for r in reversed(store.recent(int(sys.argv[2]) if len(sys.argv) > 2 else 30)):
        print(f"{r['at'][:19]}  {r['kind']:<9} {r['page'] or '-'}  user={str(r.get('user_id') or '-')[:8]}")
        print(f"    {r['message']}")
        if r.get("stack"):
            print("    " + r["stack"][:800].replace("\n", "\n    "))
        print(f"    {r['agent'][:120]}")
