"""database.py - the only file that talks to the Supabase tables (see schema.sql).

ONE LOGIN, ONE SET OF DATA: clients, entries and expenses carry owner_id. Every helper REQUIRES `owner=` and always
filters by it, so one user can never read or change another user's rows. Forgetting it raises instead of leaking.
The businesses row has id = the login's user id.
"""
import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv(Path(__file__).with_name(".env"))   # SUPABASE_URL / SUPABASE_KEY (the SECRET key) / APP_TIMEZONE

supabase: Client = create_client(os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_KEY", ""))
APP_TZ = ZoneInfo(os.getenv("APP_TIMEZONE", "America/New_York"))

OWNER_TABLES = {"clients", "entries", "expenses"}
PAGE = 1000   # Supabase returns at most ~1000 rows per request


def today_local() -> str:
    return datetime.now(APP_TZ).strftime("%Y-%m-%d")


def _check(table: str, owner) -> None:
    if table not in OWNER_TABLES:
        raise RuntimeError(f"Unknown table '{table}'")
    if not owner:
        raise RuntimeError(f"Query on '{table}' without an owner - refused")


def list_rows(table: str, owner, order: str = "created_at", gte: dict | None = None, lte: dict | None = None,
              **eq) -> list[dict]:
    """All of this owner's rows, optionally filtered (eq: column == value, gte/lte: date ranges)."""
    _check(table, owner)
    rows, start = [], 0
    while True:
        q = supabase.table(table).select("*").eq("owner_id", owner)
        for k, v in eq.items():
            q = q.eq(k, v)
        for k, v in (gte or {}).items():
            q = q.gte(k, v)
        for k, v in (lte or {}).items():
            q = q.lte(k, v)
        chunk = q.order(order).order("id").range(start, start + PAGE - 1).execute().data or []
        rows += chunk
        if len(chunk) < PAGE:
            return rows
        start += PAGE


def get_row(table: str, row_id, owner) -> dict | None:
    _check(table, owner)
    rows = supabase.table(table).select("*").eq("owner_id", owner).eq("id", row_id).execute().data
    return rows[0] if rows else None


def insert_row(table: str, data: dict, owner) -> dict:
    _check(table, owner)
    return supabase.table(table).insert({**data, "owner_id": owner}).execute().data[0]


def update_row(table: str, row_id, data: dict, owner) -> dict | None:
    _check(table, owner)
    data = {k: v for k, v in data.items() if k not in ("id", "owner_id")}   # a row never changes hands
    if data:
        supabase.table(table).update(data).eq("owner_id", owner).eq("id", row_id).execute()
    return get_row(table, row_id, owner)


def delete_row(table: str, row_id, owner) -> None:
    _check(table, owner)
    supabase.table(table).delete().eq("owner_id", owner).eq("id", row_id).execute()


# ---------- many rows in ONE request (owner, 2026-12-03: deleting a daily note's visits one by one took ages) ----------
def _where(q, gte: dict | None, gt: dict | None, neq: dict | None, eq: dict):
    for k, v in eq.items():
        q = q.eq(k, v)
    for k, v in (gte or {}).items():
        q = q.gte(k, v)
    for k, v in (gt or {}).items():
        q = q.gt(k, v)
    for k, v in (neq or {}).items():
        q = q.neq(k, v)
    return q


def insert_rows(table: str, rows: list[dict], owner) -> None:
    _check(table, owner)
    if rows:
        supabase.table(table).insert([{**r, "owner_id": owner} for r in rows]).execute()


def update_where(table: str, owner, data: dict, gte: dict | None = None, gt: dict | None = None,
                 neq: dict | None = None, **eq) -> None:
    _check(table, owner)
    data = {k: v for k, v in data.items() if k not in ("id", "owner_id")}   # a row never changes hands
    if data and eq:   # never "every row of this owner" by mistake
        _where(supabase.table(table).update(data).eq("owner_id", owner), gte, gt, neq, eq).execute()


def delete_where(table: str, owner, gte: dict | None = None, gt: dict | None = None, neq: dict | None = None,
                 **eq) -> None:
    _check(table, owner)
    if eq:   # never "every row of this owner" by mistake
        _where(supabase.table(table).delete().eq("owner_id", owner), gte, gt, neq, eq).execute()


# ---------- the business / settings row ----------
def get_business(user_id) -> dict | None:
    rows = supabase.table("businesses").select("*").eq("id", user_id).execute().data
    return rows[0] if rows else None


def create_business(user_id, data: dict) -> dict:
    return supabase.table("businesses").insert({**data, "id": user_id}).execute().data[0]


def update_business(user_id, data: dict) -> dict | None:
    data = {k: v for k, v in data.items() if k != "id"}
    if data:
        supabase.table("businesses").update(data).eq("id", user_id).execute()
    return get_business(user_id)


# =====================================================================================================
# Files (Supabase Storage, PRIVATE buckets made on first use): the receipt photos, and the photos and PDFs added to a
# task. Paths always start with the owner's id.
# =====================================================================================================
RECEIPTS = "receipts"
JOB_FILES = "job-files"
_ready_buckets: set[str] = set()


def _bucket(name: str):
    if name not in _ready_buckets:
        try:
            supabase.storage.create_bucket(name, options={"public": False})
        except Exception:
            pass   # already there
        _ready_buckets.add(name)
    return supabase.storage.from_(name)


def _receipts():
    return _bucket(RECEIPTS)


def _own_path(owner, path: str) -> str:
    if not owner or not path.startswith(f"{owner}/"):
        raise RuntimeError("A file of another owner - refused")
    return path


def save_receipt(owner, name: str, data: bytes, content_type: str) -> str:
    path = _own_path(owner, f"{owner}/{name}")
    _receipts().upload(path, data, {"content-type": content_type, "upsert": "true"})
    return path


def load_receipt(owner, path: str) -> bytes:
    return _receipts().download(_own_path(owner, path))


def delete_receipt(owner, path: str) -> None:
    _receipts().remove([_own_path(owner, path)])


# the photos and PDFs added to a task ("📎 Добавить"): <owner>/<entry id>/<file name>; the folder is the list
def save_job_file(owner, path: str, data: bytes, content_type: str) -> str:
    _bucket(JOB_FILES).upload(_own_path(owner, path), data, {"content-type": content_type, "upsert": "false"})
    return path


def list_job_files(owner, folder: str) -> list[dict]:
    """The files in a task's folder, by name (names start with the time they were added): [{"name", "size"}]."""
    items = _bucket(JOB_FILES).list(_own_path(owner, folder), {"limit": 100, "sortBy": {"column": "name", "order": "asc"}})
    return [{"name": i["name"], "size": int((i.get("metadata") or {}).get("size") or 0)} for i in items if i.get("id")]


def load_job_file(owner, path: str) -> bytes:
    return _bucket(JOB_FILES).download(_own_path(owner, path))


def delete_job_files(owner, paths: list[str]) -> None:
    if paths:
        _bucket(JOB_FILES).remove([_own_path(owner, p) for p in paths])
