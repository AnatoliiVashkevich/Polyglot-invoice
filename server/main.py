"""main.py - the API of the master's notebook (FastAPI). Run:  venv\\Scripts\\python -m uvicorn main:app --host 0.0.0.0

The app (docs/SPEC.md): ONE record per job, an "entry" (the day, the client, what was done, the amount, and whether the
money is waited for or paid), the clients, the expenses and the Money screen. No job statuses, nothing changes by
itself behind the user's back. Every route below /api (except sign-in) needs the signed-in user (auth.current_user)
and only sees that user's rows.
"""
import asyncio
import base64
import json
import logging
import re
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Literal

from fastapi import Depends, FastAPI, File, HTTPException, Query, Response, UploadFile, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from starlette.concurrency import run_in_threadpool

import ai
import app_report
import auth
import database as db
import errors
import invoice_pdf
import languages
import live_voice
import numbering
import tidy
from money import dec, totals

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("notebook")
app = FastAPI(title="Master's notebook")

# A crash still answers as JSON with the CORS header (errors.py). It must be added BEFORE CORS, to sit inside it.
app.add_middleware(errors.CatchServerErrors)
# The site runs in a browser on another address: the browser asks the server first (WEB_ORIGINS in .env / Render).
app.add_middleware(
    CORSMiddleware,
    allow_origins=auth.web_origins(),
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "X-Not-Translated"],
)
app.include_router(auth.router)
app.include_router(errors.router)   # the app's own errors (errors.py)

Lang = Literal["en", "es", "pt", "ru", "uk"]


def _date(v):
    if v in (None, ""):
        return None
    return date.fromisoformat(str(v)[:10]).isoformat()   # raises ValueError -> 422 for a bad date


def _time(v):
    v = (v or "").strip()
    if v and (len(v) != 5 or v[2] != ":" or not (v[:2] + v[3:]).isdigit() or int(v[:2]) > 23 or int(v[3:]) > 59):
        raise ValueError("time must be HH:MM")
    return v


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


# A screen's database reads go at the same time (owner, 2026-12-12: "нажимаю на вкладку… опять довольно долго жду").
# Each read is a trip to Supabase, so the screen waits for the longest one, not for all of them in a row.
_reads = ThreadPoolExecutor(max_workers=8, thread_name_prefix="db-read")


def _together(*reads):
    """Runs independent reads (functions without arguments) at the same time; their answers in the same order."""
    futures = [_reads.submit(read) for read in reads]
    return [f.result() for f in futures]


@app.get("/api/health")
def health():
    return {"status": "ok"}


# =====================================================================================================
# Settings (the businesses row: what the PDF prints, the app language, the sales tax)
# =====================================================================================================
class SettingsPatch(BaseModel):
    name: str | None = Field(None, max_length=200)
    logo_url: str | None = None
    phone: str | None = Field(None, max_length=50)
    email: str | None = Field(None, max_length=200)
    address: str | None = Field(None, max_length=500)
    payment_info: str | None = Field(None, max_length=1000)
    app_language: Lang | None = None
    doc_language: Lang | None = None
    tax_rate: float | None = Field(None, ge=0, le=30)
    due_days: Literal[0, 7, 15, 30] | None = None
    invoice_terms: str | None = Field(None, max_length=2000)
    trade: str | None = Field(None, max_length=300)   # "What kind of work do you do?" -> the AI's context
    signature: str | None = Field(None, max_length=400_000)   # the master's signature for the PDFs; '' = none

    @field_validator("signature")
    @classmethod
    def _png_picture(cls, v):
        if v and not v.startswith("data:image/png;base64,"):
            raise ValueError("The signature must be a picture.")
        return v


def _business(uid: str) -> dict:
    return db.get_business(uid) or db.create_business(uid, {})


@app.get("/api/settings")
def get_settings(uid: str = Depends(auth.current_user)):
    return {k: v for k, v in _business(uid).items() if k != "my_prices"}


@app.patch("/api/settings")
def patch_settings(body: SettingsPatch, uid: str = Depends(auth.current_user)):
    _business(uid)
    return db.update_business(uid, body.model_dump(exclude_unset=True))


# =====================================================================================================
# Clients
# =====================================================================================================
class ClientAddress(BaseModel):
    """One more address of a client (a rental, an office…)."""
    label: str = Field("", max_length=60)
    address: str = Field(..., min_length=1, max_length=500)


class ClientIn(BaseModel):
    name: str = Field("", max_length=200)
    phone: str = Field("", max_length=50)
    email: str = Field("", max_length=200)
    address: str = Field("", max_length=500)
    notes: str = Field("", max_length=5000)
    preferred_language: Literal["", "en", "es", "pt", "ru", "uk"] = ""
    addresses: list[ClientAddress] | None = None   # other job addresses (the main `address` is the billing one)
    use_existing: bool = False   # a client with the same phone or email exists -> use it (no duplicate)


class ClientPatch(BaseModel):
    name: str | None = Field(None, max_length=200)
    phone: str | None = Field(None, max_length=50)
    email: str | None = Field(None, max_length=200)
    address: str | None = Field(None, max_length=500)
    notes: str | None = Field(None, max_length=5000)
    preferred_language: Literal["", "en", "es", "pt", "ru", "uk"] | None = None
    addresses: list[ClientAddress] | None = Field(None, max_length=20)


def _client_or_404(client_id, uid) -> dict:
    row = db.get_row("clients", client_id, uid)
    if not row:
        raise HTTPException(404, "Client not found.")
    return row


def phone_key(phone: str) -> str:
    """Phone numbers compared by their last 10 digits: "+1 (561) 555-0101" == "561-555-0101"."""
    digits = "".join(ch for ch in phone or "" if ch.isdigit())
    return digits[-10:] if len(digits) >= 7 else ""


def find_same_client(clients: list[dict], phone: str, email: str) -> dict | None:
    p, e = phone_key(phone), (email or "").strip().lower()
    for c in clients:
        if (p and phone_key(c.get("phone", "")) == p) or (e and (c.get("email") or "").strip().lower() == e):
            return c
    return None


@app.get("/api/clients")
def list_clients(uid: str = Depends(auth.current_user)):
    """A-Z; each with owes (money waited for), late (waited for past its due date), owes_late (that part of owes),
    scheduled (how many jobs are «Запланировано»: the Clients tab's chips, owner 2026-12-14) and last_used (the newest
    entry), so the app can show the recent clients first."""
    today = db.today_local()
    owes: dict[str, Decimal] = {}
    owes_late: dict[str, Decimal] = {}
    scheduled: dict[str, int] = {}
    last_used: dict[str, str] = {}
    entries, clients = _together(lambda: db.list_rows("entries", uid), lambda: db.list_rows("clients", uid))
    for e in entries:
        cid = e.get("client_id")
        if not cid:
            continue
        if str(e.get("created_at", "")) > last_used.get(cid, ""):
            last_used[cid] = str(e["created_at"])
        if e.get("money_status") == "waiting":
            owes[cid] = owes.get(cid, Decimal(0)) + dec(e.get("amount"))
            if e.get("due_date") and str(e["due_date"]) < today:
                owes_late[cid] = owes_late.get(cid, Decimal(0)) + dec(e.get("amount"))
        elif (e.get("money_status") or "none") == "none":   # «Запланировано»: no payment yet
            scheduled[cid] = scheduled.get(cid, 0) + 1
    rows = [{**c, "owes": float(owes.get(c["id"], 0)), "late": c["id"] in owes_late,
             "owes_late": float(owes_late.get(c["id"], 0)), "scheduled": scheduled.get(c["id"], 0),
             "last_used": last_used.get(c["id"], "")}
            for c in clients]
    return sorted(rows, key=lambda c: c["name"].lower())


@app.post("/api/clients", status_code=201)
def create_client(body: ClientIn, response: Response, uid: str = Depends(auth.current_user)):
    data = body.model_dump(exclude={"use_existing"}, exclude_none=True)
    data["name"] = data["name"].strip()
    if not data["name"]:
        raise HTTPException(400, "Please enter the client's name.")
    if body.use_existing:
        same = find_same_client(db.list_rows("clients", uid), data["phone"], data["email"])
        if same:
            response.status_code = 200
            return same
    return db.insert_row("clients", data, uid)


class TidyAsk(BaseModel):
    name: str = Field("", max_length=200)
    phone: str = Field("", max_length=50)
    email: str = Field("", max_length=200)
    address: str = Field("", max_length=500)


@app.post("/api/clients/tidy")
def clients_tidy(body: TidyAsk, uid: str = Depends(auth.current_user)):
    """Suggested fixes to a client's info, "was -> becomes"; the app asks before changing anything (no AI)."""
    return tidy.suggestions(body.model_dump())


@app.get("/api/clients/{client_id}")
def get_client(client_id: str, uid: str = Depends(auth.current_user)):
    return _client_or_404(client_id, uid)


@app.patch("/api/clients/{client_id}")
def patch_client(client_id: str, body: ClientPatch, uid: str = Depends(auth.current_user)):
    _client_or_404(client_id, uid)
    data = body.model_dump(exclude_unset=True)
    if "name" in data:
        data["name"] = (data["name"] or "").strip()
        if not data["name"]:
            raise HTTPException(400, "Please enter the client's name.")
    return db.update_row("clients", client_id, data, uid)


@app.delete("/api/clients/{client_id}", status_code=204)
def delete_client(client_id: str, uid: str = Depends(auth.current_user)):
    """Their entries stay (without the client), so no money record disappears."""
    _client_or_404(client_id, uid)
    db.delete_row("clients", client_id, uid)


# =====================================================================================================
# Entries: one record per job. The money: none (nothing marked yet) -> waiting (with a due date) -> paid.
# =====================================================================================================
class Line(BaseModel):
    """A line of the estimate / invoice sheet: work, bought for the client, my product (sales tax), or a discount."""
    text: str = Field("", max_length=500)
    qty: float = Field(1, ge=0, le=100000)
    price: float = Field(0, ge=-1000000, le=1000000)
    kind: Literal["work", "material", "product", "discount"] = "work"
    pct: float | None = Field(None, ge=0, le=100)   # a discount line: % of the subtotal (else price is the amount)
    ai_price: bool | None = None   # a price the AI suggested and the user hasn't changed yet (shown grey)
    # the AI's usual price range for one (🎤 work said without a price): a hint under the price in the app, kept when
    # the price is changed, never on the PDF (owner, 2026-12-10)
    ai_low: float | None = Field(None, ge=0, le=1000000)
    ai_high: float | None = Field(None, ge=0, le=1000000)
    # translations for the PDF: {"en": {"src": the text it was made from, "text": the translation, "hand": True}}
    tr: dict[str, dict[str, str | bool | int]] | None = None


MoneyStatus = Literal["none", "waiting", "paid"]


class EntryFields(BaseModel):
    client_id: str | None = None   # who pays: the invoice and the reminders go to them
    site_client_id: str | None = None   # «Куда ехать»: the client the job is at, when another one pays (null = none)
    entry_date: str | None = None
    entry_time: str | None = None   # HH:MM, "" = no time
    address: str | None = Field(None, max_length=500)
    description: str | None = Field(None, max_length=5000)
    amount: float | None = Field(None, ge=0, le=10_000_000)
    money_status: MoneyStatus | None = None
    due_date: str | None = None
    paid_at: str | None = None
    lines: list[Line] | None = Field(None, max_length=200)
    bundled_entry_ids: list[str] | None = Field(None, max_length=100)   # other unpaid entries on the same invoice
    tax_rate: float | None = Field(None, ge=0, le=30)   # sent = typed on the sheet: also the default for new entries
    est_number: str | None = Field(None, max_length=40)
    inv_number: str | None = Field(None, max_length=40)
    client_signature: str | None = Field(None, max_length=400_000)   # the client signs the estimate (PNG); '' = remove
    client_signed_name: str | None = Field(None, max_length=200)

    @field_validator("entry_date", "due_date", "paid_at")
    @classmethod
    def _dates(cls, v):
        return _date(v)

    @field_validator("client_signature")
    @classmethod
    def _png_picture(cls, v):
        if v and not v.startswith("data:image/png;base64,"):
            raise ValueError("The signature must be a picture.")
        return v

    @field_validator("entry_time")
    @classmethod
    def _times(cls, v):
        return None if v is None else _time(v)


def _entry_or_404(entry_id, uid) -> dict:
    row = db.get_row("entries", entry_id, uid)
    if not row:
        raise HTTPException(404, "Not found.")
    return row


def _sums(row: dict) -> dict:
    """subtotal / tax / total of the sheet; without lines the total is simply the amount typed in."""
    lines = row.get("lines") or []
    if not lines:
        amount = float(row.get("amount") or 0)
        return {"subtotal": amount, "tax": 0.0, "total": amount}
    t = totals(lines, row.get("tax_rate") or 0)   # sales tax on "product" lines only
    return {k: float(t[k]) for k in ("subtotal", "tax", "total")}


def _shown(rows: list[dict], uid: str, clients: list[dict] | None = None) -> list[dict]:
    """What the app shows: + the client's name and phone, the sums, and the two marks computed on the fly:
    late = money waited for past its due date; past = the day passed and nothing about money is marked yet.
    The client's signature picture stays on the server (only the PDF prints it): client_signed says it is there.
    clients: this user's clients when the caller has read them already (read here otherwise)."""
    if clients is None:
        clients = db.list_rows("clients", uid) if rows else []
    clients = {c["id"]: c for c in clients}
    today = db.today_local()
    out = []
    for r in rows:
        c = clients.get(r.get("client_id")) or {}
        status = r.get("money_status") or "none"
        kept = {k: v for k, v in r.items() if k not in ("client_signature", "pdf_snapshot")}
        site = clients.get(r.get("site_client_id")) or {}
        out.append({**kept, **_sums(r), "client_signed": bool(r.get("client_signature")),
                    "client_name": c.get("name", ""), "client_phone": c.get("phone", ""),
                    "client_email": c.get("email", ""), "client_language": c.get("preferred_language", ""),
                    "site_client_name": site.get("name", ""),
                    "late": status == "waiting" and bool(r.get("due_date")) and str(r["due_date"]) < today,
                    "past": status == "none" and str(r.get("entry_date") or "") < today})
    return out


def _money_rules(data: dict, old: dict) -> dict:
    """Waiting gets a due date (today if none is chosen); paid gets the day it was paid (today if none); any
    other status clears the paid day. The due date stays with every status: it can be set at any time (owner,
    2026-12-14: "Поля эти нажимаются в любой момент времени… Не надо ограничивать")."""
    if "money_status" not in data:
        return data
    today = db.today_local()
    status, was = data["money_status"], old.get("money_status") or "none"
    data = dict(data)
    if status == "paid":
        data["paid_at"] = data.get("paid_at") or (old.get("paid_at") if was == "paid" else None) or today
    else:
        data["paid_at"] = None
    if status == "waiting":
        data["due_date"] = data.get("due_date") or old.get("due_date") or today
    return data


def _with_line_sums(data: dict, lines: list[dict], tax_rate) -> dict:
    """With lines, the amount IS the sheet's total (one sum, no second number to keep in step). One discount line,
    kept with its current amount for the PDF."""
    if not lines:
        return data
    t = totals(lines, tax_rate or 0)
    first = next((i for i, x in enumerate(lines) if x.get("kind") == "discount"), None)
    lines = [({**x, "qty": 1, "price": float(t["discount"])} if x.get("kind") == "discount" else x)
             for i, x in enumerate(lines) if x.get("kind") != "discount" or i == first]
    return {**data, "lines": lines, "amount": float(t["total"])}


UNSIGNED = {"client_signature": "", "client_signed_name": "", "client_signed_at": None}


def _signed_content(row: dict) -> tuple:
    """What the client's signature covers: the lines (work, prices), the tax and the client."""
    lines = tuple((str(x.get("text") or ""), float(x.get("qty") or 0), float(x.get("price") or 0), x.get("kind") or "work",
                   x.get("pct")) for x in row.get("lines") or [])
    return lines, float(row.get("tax_rate") or 0), row.get("client_id")


def _signature_rules(data: dict, old: dict) -> dict:
    """A new signature gets its name and time; '' removes it. A signed estimate whose lines, tax or client change
    loses the signature: the client signed what it was before (the app says so before saving)."""
    data = dict(data)
    if "client_signature" in data:
        sign = data["client_signature"] or ""
        data.update({"client_signature": sign, "client_signed_name": (data.get("client_signed_name") or "").strip() if sign else "",
                     "client_signed_at": _now() if sign else None})
    else:
        data.pop("client_signed_name", None)
        if old.get("client_signature") and _signed_content(old) != _signed_content({**old, **data}):
            data.update(UNSIGNED)
    return data


def _carry_translations(old_lines: list[dict], new_lines: list[dict]) -> list[dict]:
    """Lines sent again keep the translations remembered for the same text (the PDF adds them on the server, so the
    app may send a line without its newest ones). Empty fields are left out."""
    known: dict[str, dict] = {}
    for x in old_lines:
        if x.get("tr"):
            known.setdefault(x.get("text") or "", {}).update(x["tr"])
    out = []
    for x in new_lines:
        x = {k: v for k, v in x.items() if v is not None}
        tr = {**known.get(x.get("text") or "", {}), **(x.get("tr") or {})}
        out.append({**x, "tr": tr} if tr else {k: v for k, v in x.items() if k != "tr"})
    return out


def _remember_tax(uid: str, rate) -> None:
    """A tax rate typed on a sheet is also the starting rate of the next entries (typed once, not every time)."""
    if rate is not None and float(_business(uid).get("tax_rate") or 0) != float(rate):
        db.update_business(uid, {"tax_rate": rate})


def _check_links(data: dict, uid: str, entry_id: str | None = None, old: dict | None = None) -> None:
    """old: the entry as it is (a change), so the client and the person at the job are checked together."""
    if data.get("client_id"):
        _client_or_404(data["client_id"], uid)
    if data.get("site_client_id"):
        _client_or_404(data["site_client_id"], uid)
    old = old or {}
    site = data["site_client_id"] if "site_client_id" in data else old.get("site_client_id")
    if site and site == (data["client_id"] if "client_id" in data else old.get("client_id")):
        raise HTTPException(400, "This client already pays for the task.")
    for other in data.get("bundled_entry_ids") or []:
        if other == entry_id:
            raise HTTPException(400, "An entry can't be added to itself.")
        _entry_or_404(other, uid)


def _pay_bundle(row: dict, uid: str) -> None:
    """Paying an invoice that holds other entries marks them paid too, on the same day."""
    for other in row.get("bundled_entry_ids") or []:
        if db.get_row("entries", other, uid):
            db.update_row("entries", other, {"money_status": "paid", "paid_at": row.get("paid_at"), "updated_at": _now()}, uid)


@app.get("/api/entries")
def list_entries(start: str | None = None, end: str | None = None, client_id: str | None = None,
                 site_client_id: str | None = None, uid: str = Depends(auth.current_user)):
    """The calendar asks for a date range (start / end, YYYY-MM-DD); the client's page asks by client_id (what they
    pay for) and by site_client_id (the jobs at their place that another client pays for, «Куда ехать»)."""
    try:
        s, e = _date(start), _date(end)
    except ValueError:
        raise HTTPException(422, "Bad date.")
    eq = {k: v for k, v in (("client_id", client_id), ("site_client_id", site_client_id)) if v}
    rows, clients = _together(
        lambda: db.list_rows("entries", uid, order="entry_date", gte={"entry_date": s} if s else None,
                             lte={"entry_date": e} if e else None, **eq),
        lambda: db.list_rows("clients", uid))
    rows.sort(key=lambda r: (str(r.get("entry_date") or ""), r.get("entry_time") or "99:99", str(r.get("created_at") or "")))
    return _shown(rows, uid, clients)


@app.post("/api/entries", status_code=201)
def create_entry(body: EntryFields, uid: str = Depends(auth.current_user)):
    data = body.model_dump(exclude_none=True)
    _check_links(data, uid)
    _remember_tax(uid, body.tax_rate)
    data.setdefault("entry_date", db.today_local())
    data.setdefault("tax_rate", float(_business(uid).get("tax_rate") or 0))
    data = _money_rules(data, {})
    data = _signature_rules(data, {}) if data.get("client_signature") else {k: v for k, v in data.items() if not k.startswith("client_sign")}
    data["lines"] = _carry_translations([], data.get("lines") or [])
    data = _with_line_sums(data, data["lines"], data["tax_rate"])
    row = db.insert_row("entries", data, uid)
    if row.get("money_status") == "paid":
        _pay_bundle(row, uid)
    return _shown([row], uid)[0]


@app.get("/api/entries/{entry_id}")
def get_entry(entry_id: str, uid: str = Depends(auth.current_user)):
    row, clients = _together(lambda: _entry_or_404(entry_id, uid), lambda: db.list_rows("clients", uid))
    return _shown([row], uid, clients)[0]


@app.patch("/api/entries/{entry_id}")
def patch_entry(entry_id: str, body: EntryFields, uid: str = Depends(auth.current_user)):
    old = _entry_or_404(entry_id, uid)
    data = body.model_dump(exclude_unset=True)
    if "entry_date" in data and not data["entry_date"]:
        raise HTTPException(400, "Please choose the day.")
    if "money_status" in data and data["money_status"] is None:
        raise HTTPException(400, "Unknown money mark.")
    for key, empty in (("entry_time", ""), ("address", ""), ("description", ""), ("est_number", ""),
                       ("inv_number", ""), ("amount", 0), ("lines", []), ("bundled_entry_ids", [])):
        if key in data and data[key] is None:   # "cleared" in the app = empty, never a missing value in the table
            data[key] = empty
    if "tax_rate" in data and data["tax_rate"] is None:
        data.pop("tax_rate")
    _check_links(data, uid, entry_id, old)
    _remember_tax(uid, data.get("tax_rate"))
    data = _money_rules(data, old)
    if "lines" in data:
        data["lines"] = _carry_translations(old.get("lines") or [], data["lines"])
    lines = data["lines"] if "lines" in data else (old.get("lines") or [])
    if lines and ({"lines", "tax_rate", "amount"} & data.keys()):
        rate = data["tax_rate"] if data.get("tax_rate") is not None else old.get("tax_rate") or 0
        data = _with_line_sums(data, lines, rate)
    data = _signature_rules(data, old)
    row = db.update_row("entries", entry_id, {**data, "updated_at": _now()}, uid)
    if row.get("money_status") == "paid" and (old.get("money_status") != "paid" or "bundled_entry_ids" in data):
        _pay_bundle(row, uid)
    return _shown([row], uid)[0]


@app.delete("/api/entries/{entry_id}", status_code=204)
def delete_entry(entry_id: str, uid: str = Depends(auth.current_user)):
    _entry_or_404(entry_id, uid)
    db.delete_row("entries", entry_id, uid)
    try:   # the task's photos and PDFs go with it
        folder = f"{uid}/{entry_id}"
        db.delete_job_files(uid, [f"{folder}/{f['name']}" for f in db.list_job_files(uid, folder)])
    except Exception as e:
        log.warning("the task's files were not removed: %s", e)


# ---------- 📎 the photos and PDFs added to a task (owner, 2026-12-10) ----------
# Kept in storage, in the task's own folder: <owner>/<entry id>/<added at, ms>-<4 hex>-<the file's name>.<ext>, the
# name in base64url (any language, safe in a storage path). No table: the folder is the list. Private: shown in the
# task only, never on the estimate, the invoice or their PDF.
JOB_FILE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf"}
MAX_JOB_FILE_BYTES = 20 * 1024 * 1024
MAX_JOB_FILES = 40
JOB_FILE_NAME = re.compile(r"^\d{17}-[0-9a-f]{4}-[A-Za-z0-9_-]*\.(jpg|png|webp|pdf)$")


def _job_file_name(original: str, ext: str) -> str:
    stem = original.replace("\\", "/").rsplit("/", 1)[-1]
    stem = " ".join((stem.rsplit(".", 1)[0] if "." in stem else stem).split())[:60]
    coded = base64.urlsafe_b64encode(stem.encode("utf-8")).decode("ascii").rstrip("=")
    added = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")[:17]
    return f"{added}-{uuid.uuid4().hex[:4]}-{coded}.{ext}"


def _job_file(name: str, size: int) -> dict:
    """What the app shows: the kind (a photo is a picture, a PDF a row with its title) and the file's own name."""
    stem, ext = name.rsplit(".", 1)
    coded = stem.split("-", 2)[2]
    try:
        title = base64.urlsafe_b64decode(coded + "=" * (-len(coded) % 4)).decode("utf-8")
    except ValueError:
        title = ""
    kind = "pdf" if ext == "pdf" else "photo"
    return {"name": name, "kind": kind, "title": f"{title or ('file' if kind == 'pdf' else 'photo')}.{ext}", "size": size}


def _job_files(uid: str, entry_id: str) -> list[dict]:
    return [_job_file(f["name"], f["size"]) for f in db.list_job_files(uid, f"{uid}/{entry_id}") if JOB_FILE_NAME.match(f["name"])]


@app.get("/api/entries/{entry_id}/files")
def job_files(entry_id: str, uid: str = Depends(auth.current_user)):
    _entry_or_404(entry_id, uid)
    return _job_files(uid, entry_id)


@app.post("/api/entries/{entry_id}/files")
async def add_job_file(entry_id: str, file: UploadFile = File(...), uid: str = Depends(auth.current_user)):
    _entry_or_404(entry_id, uid)
    data = await file.read(MAX_JOB_FILE_BYTES + 1)
    if len(data) > MAX_JOB_FILE_BYTES:
        raise HTTPException(413, "The file is too big (20 MB at most).")
    if not data:
        raise HTTPException(400, "The file is empty.")
    mime = _sniff(data)   # what the file really is (the label sent with it can be wrong)
    if mime == "image/heic":
        raise HTTPException(415, "This photo format (HEIC) can't be read. Please update the app and try again.")
    if mime not in JOB_FILE_TYPES:
        raise HTTPException(415, "Please choose a photo or a PDF.")
    if len(_job_files(uid, entry_id)) >= MAX_JOB_FILES:
        raise HTTPException(409, "This task has too many files.")
    name = _job_file_name(file.filename or "", JOB_FILE_TYPES[mime])
    db.save_job_file(uid, f"{uid}/{entry_id}/{name}", data, mime)
    return _job_file(name, len(data))


@app.get("/api/entries/{entry_id}/files/{name}")
def job_file(entry_id: str, name: str, uid: str = Depends(auth.current_user)):
    _entry_or_404(entry_id, uid)
    if not JOB_FILE_NAME.match(name):
        raise HTTPException(404, "No such file.")
    try:
        data = db.load_job_file(uid, f"{uid}/{entry_id}/{name}")
    except Exception as e:
        log.warning("task file not loaded: %s", e)
        raise HTTPException(404, "No such file.")
    mime = next(m for m, ext in JOB_FILE_TYPES.items() if name.endswith(f".{ext}"))
    return Response(data, media_type=mime, headers={"Cache-Control": "private, max-age=86400"})


@app.delete("/api/entries/{entry_id}/files/{name}", status_code=204)
def remove_job_file(entry_id: str, name: str, uid: str = Depends(auth.current_user)):
    _entry_or_404(entry_id, uid)
    if not JOB_FILE_NAME.match(name):
        raise HTTPException(404, "No such file.")
    db.delete_job_files(uid, [f"{uid}/{entry_id}/{name}"])


# ---------- 📄 the estimate / invoice PDF (SPEC §2) ----------
DOC_NUMBER = {"estimate": "est_number", "invoice": "inv_number"}


def _in_language(lines: list[dict], sources: list[str], lang: str, key: str, trade: str) -> tuple[list[str], bool]:
    """sources[i] (line i's text, or what the client reads of it) in `lang`. Each translation is remembered in
    lines[i]["tr"][key] with the text it was made from, so only new or changed texts go to the AI (in the sense of the
    user's trade); the user's own wording (hand) is kept. Changes `lines` in place.
    -> (the texts in `lang`, False when the AI could not translate: those lines keep their words)."""
    def known(i: int) -> str | None:
        e = (lines[i].get("tr") or {}).get(key) or {}
        ok = e.get("src") == sources[i] and (e.get("v") == ai.TR_VERSION or e.get("hand") is True)
        return str(e.get("text") or "") if ok else None

    out = [known(i) if src.strip() else src for i, src in enumerate(sources)]
    todo = [i for i, x in enumerate(out) if x is None]
    if not todo:
        return [x or "" for x in out], True
    try:
        done = ai.translate_texts([sources[i] for i in todo], lang, trade)
    except ai.AiUnavailable:
        log.warning("PDF without translation (%s)", lang)
        return [sources[i] if x is None else x for i, x in enumerate(out)], False
    for i, text in zip(todo, done):
        lines[i]["tr"] = {**(lines[i].get("tr") or {}), key: {"src": sources[i], "text": text, "v": ai.TR_VERSION}}
        out[i] = text
    return [x or "" for x in out], True


@app.get("/api/entries/{entry_id}/pdf")
def entry_pdf(entry_id: str, doc: Literal["estimate", "invoice"], lang: Lang | None = None, check: Lang | None = None,
              uid: str = Depends(auth.current_user)):
    """📄 The entry's estimate or invoice as a PDF in `lang`, the language picked on the sheet: English unless the user
    picks another (owner, 2026-12-14: "пусть будет строчка язык PDF. По умолчанию английский выбран"). Without it (an
    older app): the client's language, else the documents' language, else English.
    check=<my language> ("In my language"): what the client reads, translated back for the user to check.
    The first PDF of each kind gives the entry its number (EST-0001 / INV-0001), kept from then on.
    Header X-Not-Translated: the AI could not translate now, so some lines keep the user's words."""
    row = _entry_or_404(entry_id, uid)
    business = _business(uid)
    client = (db.get_row("clients", row["client_id"], uid) if row.get("client_id") else None) or {}
    pdf_lang = lang or client.get("preferred_language") or business.get("doc_language") or "en"
    trade = business.get("trade") or ""
    save: dict = {}

    key = DOC_NUMBER[doc]
    number = row.get(key) or ""
    if not number:
        used = {r[key] for r in db.list_rows("entries", uid) if r.get(key)}
        number = save[key] = numbering.next_number(doc, numbering.highest(used), used)

    lines = [dict(x) for x in row.get("lines") or []]
    stored = bool(lines)
    if not stored:   # no sheet yet: the task as one line (the app saves its sheet first, so this is rare)
        lines = [{"text": row.get("description") or "", "qty": 1, "price": float(row.get("amount") or 0), "kind": "work"}]
    before = json.dumps(lines, sort_keys=True, default=str)
    texts, translated = _in_language(lines, [str(x.get("text") or "") for x in lines], pdf_lang, pdf_lang, trade)
    shown_lang = pdf_lang
    if check and check != pdf_lang:
        texts, back = _in_language(lines, texts, check, f"{pdf_lang}>{check}", trade)
        translated, shown_lang = translated and back, check
    if stored and json.dumps(lines, sort_keys=True, default=str) != before:
        save["lines"] = lines   # the translations, remembered (not an edit by the user: updated_at stays)
    if save:
        db.update_row("entries", row["id"], save, uid)

    shown = [{**x, "text": text} for x, text in zip(lines, texts)
             if text.strip() or float(x.get("price") or 0) or x.get("kind") == "discount"]
    sums = totals(shown, row.get("tax_rate") or 0)
    status = row.get("money_status") or "none"
    item = {"kind": doc, "number": number, "date": row.get("entry_date"),
            "due_date": row.get("due_date") if status == "waiting" else None,
            "status": "paid" if status == "paid" else "", "paid_date": row.get("paid_at"),
            "address": row.get("address") or "", "lines": shown, "tax_rate": float(row.get("tax_rate") or 0),
            "subtotal": float(sums["subtotal"]), "tax": float(sums["tax"]), "total": float(sums["total"]),
            "terms": business.get("invoice_terms") or "", "client_signature": row.get("client_signature") or "",
            "client_signed_name": row.get("client_signed_name") or "", "client_signed_at": row.get("client_signed_at") or ""}
    pdf = invoice_pdf.build_pdf(item, client, business, shown_lang)
    headers = {"Content-Disposition": f'inline; filename="{invoice_pdf.file_name(item, shown_lang)}"'}
    if not translated:
        headers["X-Not-Translated"] = "1"
    return Response(pdf, media_type="application/pdf", headers=headers)


@app.get("/api/attention")
def attention(uid: str = Depends(auth.current_user)):
    """The calendar's loose ends (SPEC §3): the day passed and nothing about money is marked ("Were you there?"),
    and money waited for past its due date."""
    today = db.today_local()
    unmarked, waiting, clients = _together(
        lambda: db.list_rows("entries", uid, order="entry_date", money_status="none"),
        lambda: db.list_rows("entries", uid, order="due_date", money_status="waiting"),
        lambda: db.list_rows("clients", uid))
    past = [r for r in unmarked if str(r.get("entry_date") or "") < today]
    late = [r for r in waiting if r.get("due_date") and str(r["due_date"]) < today]
    return {"past": _shown(past, uid, clients), "late": _shown(late, uid, clients)}


# =====================================================================================================
# Money (SPEC §3): who owes me (late first), and for any period: earned (by the day paid) and spent (expenses)
# =====================================================================================================
@app.get("/api/money")
def money_screen(start: str, end: str, uid: str = Depends(auth.current_user)):
    try:
        s, e = _date(start), _date(end)
    except ValueError:
        raise HTTPException(422, "Bad date.")
    if not s or not e or s > e:
        raise HTTPException(422, "Bad period.")
    waiting, paid_rows, spent, clients = _together(
        lambda: db.list_rows("entries", uid, order="due_date", money_status="waiting"),
        lambda: db.list_rows("entries", uid, order="paid_at", money_status="paid", gte={"paid_at": s}, lte={"paid_at": e}),
        lambda: db.list_rows("expenses", uid, order="date", gte={"date": s}, lte={"date": e}),
        lambda: db.list_rows("clients", uid))
    owed = _shown(waiting, uid, clients)
    owed.sort(key=lambda r: (not r["late"], str(r.get("due_date") or ""), str(r.get("entry_date") or "")))
    paid = _shown(paid_rows, uid, clients)

    def total(rows, key="amount"):
        return float(sum((dec(r.get(key)) for r in rows), Decimal(0)))

    return {"owed": owed, "owed_total": total(owed), "late_total": total([r for r in owed if r["late"]]),
            "paid": sorted(paid, key=lambda r: str(r.get("paid_at") or ""), reverse=True),
            "earned": total(paid), "spent": total(spent), "expenses_count": len(spent)}


@app.get("/api/report")
def report_file(start: str, end: str, parts: str = "income,expenses", format: str = "pdf", lang: Lang = "en",
                uid: str = Depends(auth.current_user)):
    """📄 «Создать отчёт» on the Money screen (owner, 2026-12-14): income, expenses, the job schedule and the clients,
    any of them, for a period (two dates), as PDF / Excel / CSV, in the app's language (app_report.py)."""
    try:
        s, e = _date(start), _date(end)
    except ValueError:
        raise HTTPException(422, "Bad date.")
    if not s or not e or s > e:
        raise HTTPException(422, "Bad period.")
    try:
        keys = app_report.parse_parts(parts)
    except ValueError:
        raise HTTPException(422, "Choose what goes in the report.")
    if format not in app_report.FORMATS:
        raise HTTPException(422, "Unknown report format.")

    def nothing():
        return []

    clients, paid, spent, jobs, biz = _together(
        lambda: db.list_rows("clients", uid),
        (lambda: db.list_rows("entries", uid, order="paid_at", money_status="paid", gte={"paid_at": s}, lte={"paid_at": e}))
        if "income" in keys else nothing,
        (lambda: db.list_rows("expenses", uid, order="date", gte={"date": s}, lte={"date": e})) if "expenses" in keys else nothing,
        (lambda: db.list_rows("entries", uid, order="entry_date", gte={"entry_date": s}, lte={"entry_date": e}))
        if "jobs" in keys else nothing,
        lambda: _business(uid))
    data = {"clients": clients, "paid": _shown(paid, uid, clients), "expenses": spent, "jobs": _shown(jobs, uid, clients)}
    body = app_report.build(keys, data, format, s, e, biz.get("name") or "", lang)
    return Response(body, media_type=app_report.FORMATS[format],
                    headers={"Content-Disposition": f'attachment; filename="{app_report.file_name(s, e, format)}"'})


# =====================================================================================================
# Expenses: receipts added by hand or from a photo (the AI reads the store, date and amount)
# =====================================================================================================
class ExpenseFields(BaseModel):
    client_id: str | None = None
    date: str | None = None
    store: str | None = Field(None, max_length=200)
    category: str | None = Field(None, max_length=100)
    description: str | None = Field(None, max_length=1000)
    amount: float | None = Field(None, ge=0, le=10000000)
    # the photo is set only through POST /api/expenses/{id}/photo

    @field_validator("date")
    @classmethod
    def _dates(cls, v):
        return _date(v)


def _expense_or_404(expense_id, uid) -> dict:
    row = db.get_row("expenses", expense_id, uid)
    if not row:
        raise HTTPException(404, "Expense not found.")
    return row


@app.get("/api/expenses")
def list_expenses(start: str | None = None, end: str | None = None, uid: str = Depends(auth.current_user)):
    try:
        s, e = _date(start), _date(end)
    except ValueError:
        raise HTTPException(422, "Bad date.")
    rows, clients = _together(
        lambda: db.list_rows("expenses", uid, order="date", gte={"date": s} if s else None, lte={"date": e} if e else None),
        lambda: db.list_rows("clients", uid))
    names = {c["id"]: c["name"] for c in clients}
    return [{**r, "client_name": names.get(r.get("client_id"), "")} for r in rows]


@app.post("/api/expenses", status_code=201)
def create_expense(body: ExpenseFields, uid: str = Depends(auth.current_user)):
    data = body.model_dump(exclude_none=True)
    if data.get("client_id"):
        _client_or_404(data["client_id"], uid)
    data.setdefault("date", db.today_local())
    return db.insert_row("expenses", data, uid)


@app.patch("/api/expenses/{expense_id}")
def patch_expense(expense_id: str, body: ExpenseFields, uid: str = Depends(auth.current_user)):
    _expense_or_404(expense_id, uid)
    data = body.model_dump(exclude_unset=True)
    if data.get("client_id"):
        _client_or_404(data["client_id"], uid)
    return db.update_row("expenses", expense_id, data, uid)


# receipts: a photo, or a PDF (e.g. an emailed receipt); HEIC is turned into JPEG by the app
PHOTO_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/heic": "heic", "image/webp": "webp", "application/pdf": "pdf"}


async def _photo(photo: UploadFile) -> tuple[bytes, str]:
    mime = (photo.content_type or "").lower()
    if mime not in PHOTO_TYPES:   # some uploads come without a type: go by the file name
        ext = (photo.filename or "").rsplit(".", 1)[-1].lower()
        mime = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "heic": "image/heic", "webp": "image/webp",
                "pdf": "application/pdf"}.get(ext, mime)
    if mime not in PHOTO_TYPES:
        raise HTTPException(415, "Please send a photo or a PDF of the receipt.")
    data = await photo.read(ai.MAX_RECEIPT_BYTES + 1)
    if len(data) > ai.MAX_RECEIPT_BYTES:
        raise HTTPException(413, "The photo is too big.")
    if not data:
        raise HTTPException(400, "The photo is empty.")
    real = _sniff(data)
    if real == "image/heic":
        raise HTTPException(415, "This photo format (HEIC) can't be read. Please update the app and try again.")
    return data, real or mime


def _sniff(data: bytes) -> str:
    """What the file really is, from its first bytes (the label sent with it can be wrong)."""
    if data[:3] == bytes.fromhex("ffd8ff"):
        return "image/jpeg"
    if data[:8] == bytes.fromhex("89504e470d0a1a0a"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[:5] == b"%PDF-":
        return "application/pdf"
    if data[4:8] == b"ftyp" and data[8:12] in (b"heic", b"heix", b"mif1", b"msf1", b"hevc"):
        return "image/heic"
    return ""


@app.get("/api/expense-categories")
def expense_categories():
    return ai.EXPENSE_CATEGORIES


def looks_same(a: dict, amount: float, day: str) -> bool:
    """Counted once: the same amount (to the cent) within 3 days looks like the same receipt."""
    try:
        gap = abs((date.fromisoformat(str(a.get("date"))[:10]) - date.fromisoformat(day)).days)
    except ValueError:
        return False
    return abs(float(a.get("amount") or 0) - amount) < 0.005 and gap <= 3


@app.get("/api/expenses/similar")
def similar_expenses(amount: float, date_: str = Query(..., alias="date"), uid: str = Depends(auth.current_user)):
    """Before saving a receipt: expenses that look like the same one (the app asks "Save anyway?")."""
    try:
        day = _date(date_)
    except ValueError:
        raise HTTPException(422, "Bad date.")
    return [x for x in db.list_rows("expenses", uid) if looks_same(x, amount, day)]


@app.get("/api/expenses/{expense_id}")
def get_expense(expense_id: str, uid: str = Depends(auth.current_user)):
    return _expense_or_404(expense_id, uid)


@app.post("/api/expenses/{expense_id}/photo")
async def put_expense_photo(expense_id: str, photo: UploadFile = File(...), uid: str = Depends(auth.current_user)):
    """Keeps the receipt photo with the expense (proof for taxes). A new photo replaces the old one."""
    row = _expense_or_404(expense_id, uid)
    data, mime = await _photo(photo)
    path = db.save_receipt(uid, f"{expense_id}-{uuid.uuid4().hex[:8]}.{PHOTO_TYPES[mime]}", data, mime)
    if row.get("photo_url"):
        try:
            db.delete_receipt(uid, row["photo_url"])
        except Exception as e:
            log.warning("old receipt photo not removed: %s", e)
    return db.update_row("expenses", expense_id, {"photo_url": path}, uid)


@app.get("/api/expenses/{expense_id}/photo")
def get_expense_photo(expense_id: str, uid: str = Depends(auth.current_user)):
    row = _expense_or_404(expense_id, uid)
    if not row.get("photo_url"):
        raise HTTPException(404, "No photo.")
    ext = row["photo_url"].rsplit(".", 1)[-1]
    mime = next((m for m, e in PHOTO_TYPES.items() if e == ext), "image/jpeg")
    return Response(db.load_receipt(uid, row["photo_url"]), media_type=mime, headers={"Cache-Control": "private, max-age=86400"})


@app.delete("/api/expenses/{expense_id}", status_code=204)
def delete_expense(expense_id: str, uid: str = Depends(auth.current_user)):
    row = _expense_or_404(expense_id, uid)
    db.delete_row("expenses", expense_id, uid)
    if row.get("photo_url"):
        try:
            db.delete_receipt(uid, row["photo_url"])
        except Exception as e:
            log.warning("receipt photo not removed: %s", e)


@app.get("/api/languages")
def list_languages():
    """Every language the app knows a name for (A-Z with a search box)."""
    return languages.listing()


# =====================================================================================================
# AI. Every /api/ai/* endpoint goes through ONE gate, ai_user (tests/test_ai_gate.py checks it), so all the AI can be
# switched off at once (e.g. when the AI balance runs out). 503 = no AI right now: the app lets the user type instead.
# =====================================================================================================
def ai_user(uid: str = Depends(auth.current_user)) -> str:
    return uid


class AiText(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    # ✨ where the words go and the job's other words (owner, 2026-12-13: "учитывать контекст и форму")
    place: Literal["", "task", "estimate", "invoice"] = ""
    job: str = Field("", max_length=4000)


@app.post("/api/ai/voice")
async def ai_voice(audio: UploadFile = File(...), uid: str = Depends(ai_user)):
    """🎤 A recording -> the words."""
    data = await audio.read(ai.MAX_VOICE_BYTES + 1)
    if len(data) > ai.MAX_VOICE_BYTES:
        raise HTTPException(413, "The recording is too long. Please keep it under a few minutes.")
    try:
        return {"text": ai.voice_to_text(data, audio.filename or "voice.m4a", _business(uid).get("trade") or "")}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


# WebSocket AI endpoints: a browser can't send the Authorization header there, so the sign-in comes in the first
# message and the gate is called inside (tests/test_ai_gate.py checks that each of these refuses when the gate says no).
AI_SOCKETS = {"/api/ai/voice-live"}


@app.websocket("/api/ai/voice-live")
async def ai_voice_live(ws: WebSocket):
    """🎤 The words while the user speaks (live_voice.py): first {type: start, token, languages}, then the audio,
    then {type: stop}; back come {delta} pieces and the final {done}."""
    await ws.accept()
    try:
        first = await asyncio.wait_for(ws.receive_json(), 15)
        token = str(first.get("token") or "")
        await run_in_threadpool(lambda: ai_user(auth.current_user(f"Bearer {token}")))   # THE AI gate
    except HTTPException as e:
        await ws.send_json({"type": "error", "message": str(e.detail), "status": e.status_code})
        await ws.close()
        return
    except Exception:
        await ws.close()
        return
    langs = [str(l)[:5] for l in (first.get("languages") or [])][:5]
    await live_voice.relay(ws, langs)
    try:
        await ws.close()
    except RuntimeError:   # the phone already closed it
        pass


@app.post("/api/ai/note")
def ai_note(body: AiText, uid: str = Depends(ai_user)):
    """🎤 What was said -> the same words, tidy, and the words the AI was not sure of (the app asks about them)."""
    try:
        return ai.tidy_note(body.text, _business(uid).get("trade") or "", body.job)
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.post("/api/ai/lines")
def ai_lines(body: AiText, uid: str = Depends(ai_user)):
    """The work described in words -> clean lines for the estimate / invoice sheet, which the user checks."""
    try:
        return {"lines": ai.text_to_lines(body.text, _business(uid).get("trade") or "", body.place, body.job)}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


class AiTranslate(BaseModel):
    texts: list[str] = Field(..., min_length=1, max_length=10)
    lang: Lang


@app.post("/api/ai/translate")
def ai_translate(body: AiTranslate, uid: str = Depends(ai_user)):
    """A few short texts in the client's language: «💵 Запросить оплату» lists the work (up to 8 lines), which the
    user wrote in their own language (owner, 2026-12-14). Text already in that language stays as it is."""
    texts = [t.strip()[:500] for t in body.texts]
    try:
        return {"texts": ai.translate_texts(texts, body.lang, _business(uid).get("trade") or "")}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


# ✉️ One window for every message to the client (owner, 2026-12-14): the text on top is the user's to edit, tidy and
# put into another language before SMS / WhatsApp / email opens.
class AiMessageText(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)


class AiMessageTranslate(AiMessageText):
    lang: Lang


@app.post("/api/ai/message")
def ai_message(body: AiMessageText, uid: str = Depends(ai_user)):
    """✨ Organize: the message, tidy, in its own language (a message, not the task's list)."""
    try:
        return {"text": ai.tidy_message(body.text, _business(uid).get("trade") or "")}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.post("/api/ai/message/translate")
def ai_message_translate(body: AiMessageTranslate, uid: str = Depends(ai_user)):
    """🌐 Translate: the user's own message in the language picked (a ready text is made again by the app instead)."""
    try:
        return {"text": ai.translate_message(body.text, body.lang, _business(uid).get("trade") or "")}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.post("/api/ai/receipt")
async def ai_receipt(photo: UploadFile = File(...), uid: str = Depends(ai_user)):
    """🧾 A receipt photo -> {store, date, amount, category, description} for the user to check. 503 = no AI."""
    data, mime = await _photo(photo)
    biz = _business(uid)
    try:
        return ai.read_receipt(data, mime, db.today_local(), biz.get("trade") or "", biz.get("app_language") or "en")
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


class TalkMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=6000)


class ChatAsk(BaseModel):
    talk: list[TalkMessage] = Field(..., min_length=1, max_length=40)
    address: str = Field("", max_length=300)   # where the job is; "" = the user's own address from Settings


@app.post("/api/ai/chat")
def ai_chat(body: ChatAsk, uid: str = Depends(ai_user)):
    """The free AI chat (paint needed, an area, a usual price…), the answer appearing WHILE it is written. One JSON
    object per line: {"type": "delta", "text"} pieces, then {"type": "done", message, …} (or {"type": "error"}).
    503 = no AI right now (before anything is sent)."""
    biz = _business(uid)
    area, trade = body.address.strip() or (biz.get("address") or "").strip(), biz.get("trade") or ""
    parts = ai.chat_stream([m.model_dump() for m in body.talk], area, trade, "task", "words")
    try:
        first = next(parts)   # the AI is reached here: a problem is still a plain 503
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))

    def lines():
        part = first
        while True:
            kind, value = part
            if kind == "delta":
                yield json.dumps({"type": "delta", "text": value}, ensure_ascii=False) + "\n"
            else:
                yield json.dumps({"type": "done", **value}, ensure_ascii=False) + "\n"
                return
            try:
                part = next(parts)
            except ai.AiUnavailable as e:
                yield json.dumps({"type": "error", "message": str(e)}) + "\n"
                return
            except StopIteration:
                return

    return StreamingResponse(lines(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
