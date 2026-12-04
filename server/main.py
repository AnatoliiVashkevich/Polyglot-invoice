"""main.py - the Polyglot Invoice API (FastAPI). Run:  venv\\Scripts\\python -m uvicorn main:app --host 0.0.0.0

Every route below /api (except sign-in) needs the signed-in user (auth.current_user) and only sees that user's rows.
Product rules: docs/product-decisions.md.
"""
import asyncio
import json
import logging
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi import Depends, FastAPI, File, HTTPException, Query, Response, UploadFile, WebSocket
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, field_validator

import ai
import auth
import database as db
import invoice_pdf
import repeat as rep
import money
import languages
import money_export
import push
import tidy
import errors
import live_voice
from money import totals
from numbering import next_free, next_number

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("polyglot")
app = FastAPI(title="Polyglot Invoice", lifespan=push.lifespan)   # push: the reminder rounds (web version)

# The web version (web/, owner 2026-11-29) runs in a browser on another address: the browser asks the server first.
# WEB_ORIGINS: the site addresses, comma-separated (server/.env or the host's settings). The iPhone app doesn't need it.
WEB_ORIGINS = auth.web_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=WEB_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)
app.include_router(auth.router)
app.include_router(push.router)
app.include_router(errors.router)   # the app's own errors (errors.py)

Lang = Literal["en", "es", "pt", "ru", "uk"]
Kind = Literal["task", "estimate", "invoice", "note"]
Status = Literal["created", "done", "sent", "requested", "paid"]
STATUSES: dict[str, set[str]] = {
    "task": {"created", "done"},
    "note": {"created", "done"},
    "estimate": {"created", "sent"},
    "invoice": {"created", "requested", "paid"},
}
# what may still change on a paid invoice: only undoing the payment (product-decisions.md §6)
PAID_EDITABLE = {"status", "paid_date", "payment_method"}


def _date(v):
    if v in (None, ""):
        return None
    return date.fromisoformat(str(v)[:10]).isoformat()   # raises ValueError -> 422 for a bad date


def _time(v):
    v = (v or "").strip()
    if v and (len(v) != 5 or v[2] != ":" or not (v[:2] + v[3:]).isdigit() or int(v[:2]) > 23 or int(v[3:]) > 59):
        raise ValueError("time must be HH:MM")
    return v


@app.get("/api/health")
def health():
    return {"status": "ok"}


# =====================================================================================================
# Settings (the businesses row)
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
    tax_applies_to: Literal["materials", "everything"] | None = None
    due_days: Literal[0, 7, 15, 30] | None = None
    invoice_terms: str | None = Field(None, max_length=2000)
    tax_setaside_pct: float | None = Field(None, ge=0, le=60)
    trade: str | None = Field(None, max_length=300)   # "What kind of work do you do?" -> the AI's context (§6m)
    # the owner's signature drawn in the app, printed on invoices / estimates (owner, 2026-12-02); '' = none
    signature: str | None = Field(None, max_length=400_000)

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
    return {k: v for k, v in _business(uid).items() if k != "my_prices"}   # 💲 its own address below


class MyPrices(BaseModel):
    prices: dict[str, float] = Field(..., max_length=500)


@app.get("/api/my-prices")
def get_my_prices(uid: str = Depends(auth.current_user)):
    """💲 The person's own prices from Fill in prices (§20), so every device shows them in green."""
    return {"prices": _business(uid).get("my_prices") or {}}


@app.put("/api/my-prices")
def put_my_prices(body: MyPrices, uid: str = Depends(auth.current_user)):
    clean = {k[:400]: round(min(max(v, 0), 1_000_000), 2) for k, v in body.prices.items() if k.strip() and v > 0}
    _business(uid)
    return {"prices": (db.update_business(uid, {"my_prices": clean}) or {}).get("my_prices") or clean}


@app.patch("/api/settings")
def patch_settings(body: SettingsPatch, uid: str = Depends(auth.current_user)):
    _business(uid)
    return db.update_business(uid, body.model_dump(exclude_unset=True))


# =====================================================================================================
# Clients
# =====================================================================================================
class ClientAddress(BaseModel):
    """One more address of a client (a rental, an office…). The PDF shows it as JOB SITE."""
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
    # from the phone contacts: if a client with the same phone or email exists, use it (no duplicate)
    use_existing: bool = False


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


def job_flags(it: dict, today: str) -> set[str]:
    """The Clients tab filters (owner, 2026-11-20), the same rules as the calendar's Needs action (§5c):
    not_sent = an invoice / estimate not sent; late = an invoice waiting past its due date; upcoming = a task not done,
    today or later; action = not sent, waiting for money, or a task for today or earlier that isn't done."""
    kind, status, day = it.get("kind"), it.get("status"), str(it.get("date") or "")
    flags = set()
    if kind in ("invoice", "estimate") and status == "created":
        flags |= {"not_sent", "action"}
    if kind == "invoice" and status == "requested":
        flags.add("action")
        if it.get("due_date") and str(it["due_date"]) < today:
            flags.add("late")
    if kind == "task" and status != "done":
        flags.add("upcoming" if day >= today else "action")
        if day == today:
            flags.add("action")
    return flags


@app.get("/api/clients")
def list_clients(uid: str = Depends(auth.current_user)):
    """A-Z, each with last_used (when their newest job was created) so the app can show recent clients first,
    paid (all paid invoices) and owes (invoices sent and waiting for money) for the Clients tab."""
    last_used: dict[str, str] = {}
    paid: dict[str, Decimal] = {}
    owes: dict[str, Decimal] = {}
    flags: dict[str, set[str]] = {}
    today = db.today_local()
    for it in db.list_rows("items", uid):
        cid = it.get("client_id")
        if not cid:
            continue
        flags.setdefault(cid, set()).update(job_flags(it, today))
        if str(it.get("created_at", "")) > last_used.get(cid, ""):
            last_used[cid] = str(it["created_at"])
        if it.get("kind") == "invoice" and it.get("status") in ("paid", "requested"):
            box = paid if it["status"] == "paid" else owes
            box[cid] = box.get(cid, Decimal(0)) + Decimal(str(it.get("total") or 0))
    rows = [{**c, "last_used": last_used.get(c["id"], ""), "paid": float(paid.get(c["id"], 0)),
             "owes": float(owes.get(c["id"], 0)), "flags": sorted(flags.get(c["id"], set()))}
            for c in db.list_rows("clients", uid)]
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
    """Suggested fixes to a client's info, "was -> becomes" (owner, 2026-12-03); the app asks before changing anything.
    No AI: plain rules + the US Census Bureau's free address checker (tidy.py)."""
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
    """Their jobs and expenses stay (without the client), so no money record disappears."""
    _client_or_404(client_id, uid)
    db.delete_row("clients", client_id, uid)


# =====================================================================================================
# Items: task -> estimate -> invoice
# =====================================================================================================
class Line(BaseModel):
    text: str = Field("", max_length=500)
    qty: float = Field(1, ge=0, le=100000)
    price: float = Field(0, ge=-1000000, le=1000000)
    kind: Literal["work", "material", "product", "discount"] = "work"   # material = "Bought for the client" (§10b)
    cost: float | None = Field(None, ge=0, le=1000000)   # a Product line: its purchase price (from the card), for profit
    pct: float | None = Field(None, ge=0, le=100)   # a discount line: % of the subtotal (else price is the amount)
    done: bool | None = None   # a task's line not done when the job was finished (owner, 2026-12-03): False; else empty
    # translations made for the PDFs: {"en": {"src": the text it was made from, "text": the translation}}
    tr: dict[str, dict[str, str | bool | int]] | None = None   # hand: True = fixed by the user, never replaced


class Repeat(BaseModel):
    """Repeating tasks and notes (§6g): every N days / weeks / months / years, until a date or no end."""
    every: int = Field(1, ge=1, le=365)
    unit: Literal["day", "week", "month", "year"]
    until: str | None = None

    @field_validator("until")
    @classmethod
    def _until(cls, v):
        return _date(v)


class ItemFields(BaseModel):
    client_id: str | None = None
    status: Status | None = None
    date: str | None = None
    time: str | None = None
    reminder_minutes: Literal[30, 60, 1440] | None = None
    title: str | None = Field(None, max_length=500)
    address: str | None = Field(None, max_length=500)
    number: str | None = Field(None, max_length=40)
    lines: list[Line] | None = Field(None, max_length=200)
    tax_rate: float | None = Field(None, ge=0, le=30)
    tax_applies_to: Literal["materials", "everything"] | None = None
    due_date: str | None = None
    terms: str | None = Field(None, max_length=2000)
    paid_date: str | None = None
    payment_method: str | None = Field(None, max_length=50)
    from_item_id: str | None = None
    repeat: Repeat | None = None   # tasks and notes only; None in a PATCH = stop repeating

    @field_validator("date", "due_date", "paid_date")
    @classmethod
    def _dates(cls, v):
        return _date(v)

    @field_validator("time")
    @classmethod
    def _times(cls, v):
        return None if v is None else _time(v)


class NewExpense(BaseModel):
    """What the user paid for this job's materials, saved as their expense and linked to the invoice (asked at
    Create: "Add these materials to your expenses?"). add_to_invoice also adds it as a line (the app now sends the
    lines itself, so it sends False)."""
    description: str = Field("", max_length=500)
    amount: float = Field(0, ge=0, le=10000000)
    add_to_invoice: bool = True
    # from a receipt photo taken in that window (step 8 part 3): the store and the receipt's date
    store: str = Field("", max_length=200)
    date: str | None = None

    @field_validator("date")
    @classmethod
    def _dates(cls, v):
        return _date(v)


class ItemIn(ItemFields):
    kind: Kind
    expenses: list[NewExpense] = Field([], max_length=50)


def _numbers_in_use(kind: str, uid: str, except_id: str | None = None) -> tuple[set[str], str | None]:
    """(every number used for this kind, the most recently created one)."""
    rows = [r for r in db.list_rows("items", uid, kind=kind) if r.get("number") and r["id"] != except_id]
    rows.sort(key=lambda r: str(r.get("created_at", "")))
    return {r["number"] for r in rows}, (rows[-1]["number"] if rows else None)


def _check_number(kind: str, number: str, uid: str, except_id: str | None = None) -> None:
    used, _ = _numbers_in_use(kind, uid, except_id)
    if number.strip().lower() in {u.strip().lower() for u in used}:
        raise HTTPException(409, {"message": f"{number} is already used.", "next": next_free(number, used)})


def _with_client_names(items: list[dict], uid: str) -> list[dict]:
    names = {c["id"]: c["name"] for c in db.list_rows("clients", uid)} if items else {}
    return [{**it, "client_name": names.get(it.get("client_id"), "")} for it in items]


def _item_or_404(item_id, uid) -> dict:
    row = db.get_row("items", item_id, uid)
    if not row:
        raise HTTPException(404, "Not found.")
    return row


def _check_links(data: dict, uid: str) -> None:
    if data.get("client_id"):
        _client_or_404(data["client_id"], uid)
    if data.get("from_item_id"):
        _item_or_404(data["from_item_id"], uid)


def _apply_totals(row: dict) -> dict:
    lines = row.get("lines") or []
    t = totals(lines, row.get("tax_rate") or 0)   # tax on Product lines only (§10b)
    if any(x.get("kind") == "discount" for x in lines):   # the discount line keeps its current amount (for the PDF)
        lines = [{**x, "qty": 1, "price": float(t["discount"])} if x.get("kind") == "discount" else x for x in lines]
        lines = [x for i, x in enumerate(lines) if x.get("kind") != "discount" or
                 i == next(j for j, y in enumerate(lines) if y.get("kind") == "discount")]   # one discount per invoice
        row = {**row, "lines": lines}
    return {**row, **{k: float(v) for k, v in t.items() if k != "discount"}}


@app.get("/api/items")
def list_items(start: str | None = None, end: str | None = None, client_id: str | None = None,
               uid: str = Depends(auth.current_user)):
    """The calendar asks for a date range (start / end, YYYY-MM-DD); the client page asks by client_id."""
    eq = {"client_id": client_id} if client_id else {}
    if end:
        _extend_series(uid, _date(end))
    # the items and the clients' names at the same time, not one after the other (owner, 2026-12-03: "slow")
    with ThreadPoolExecutor(2) as pool:
        rows = pool.submit(db.list_rows, "items", uid, order="date",
                           gte={"date": _date(start)} if start else None,
                           lte={"date": _date(end)} if end else None, **eq)
        clients = pool.submit(db.list_rows, "clients", uid)
        names = {c["id"]: c["name"] for c in clients.result()}
        return [{**it, "client_name": names.get(it.get("client_id"), "")} for it in rows.result()]


@app.post("/api/items", status_code=201)
def create_item(body: ItemIn, uid: str = Depends(auth.current_user)):
    data = body.model_dump(exclude_none=True, exclude={"expenses"})
    kind = data["kind"]
    data.setdefault("status", "created")
    if data["status"] not in STATUSES[kind]:
        raise HTTPException(400, f"A {kind} can't be '{data['status']}'.")
    if kind == "note":
        data["client_id"] = None   # a note is not for a client
    elif not data.get("client_id"):
        raise HTTPException(400, "Please choose a client.")
    if data.get("repeat") and kind not in REPEATABLE:
        raise HTTPException(400, "Only tasks and notes can repeat.")
    _check_links(data, uid)
    data.setdefault("date", db.today_local())
    source = db.get_row("items", data["from_item_id"], uid) if data.get("from_item_id") else None
    # a task scheduled from an estimate keeps the estimate's work and prices, so the invoice gets them later
    if kind in REPEATABLE and data.get("repeat"):
        data["repeat"] = {**data["repeat"], "start": data["date"]}
        data["series_id"] = str(uuid.uuid4())
    # a task scheduled from an estimate (or from an invoice paid before the job) keeps its work and prices
    if kind == "task" and source and source["kind"] in ("estimate", "invoice") and not data.get("lines"):
        data["lines"] = source.get("lines") or []
        data.setdefault("tax_rate", float(source.get("tax_rate") or 0))
    if kind not in REPEATABLE:   # estimates and invoices: lines, number, tax, terms
        data["lines"] = data.get("lines", []) + [
            {"text": e.description.strip() or "Materials", "qty": 1, "price": e.amount, "kind": "material"}
            for e in body.expenses if e.add_to_invoice and e.amount > 0]
        if not any(line.get("text") or line.get("price") for line in data["lines"]):
            raise HTTPException(400, "Please add the work and prices.")
        number = (data.get("number") or "").strip()
        if number:
            _check_number(kind, number, uid)
        else:
            used, last = _numbers_in_use(kind, uid)
            number = next_number(kind, last, used)
        data["number"] = number   # invoices and estimates take their defaults from Settings
        biz = _business(uid)
        data.setdefault("tax_rate", float(biz.get("tax_rate") or 0))
        data.setdefault("terms", biz.get("invoice_terms") or "")
        if kind == "invoice":
            data.setdefault("due_date", (date.fromisoformat(data["date"])
                                         + timedelta(days=int(biz.get("due_days") or 0))).isoformat())
    if data["status"] == "paid":
        data.setdefault("paid_date", db.today_local())
    row = db.insert_row("items", _apply_totals(data), uid)
    if row.get("series_id"):
        row = _make_visits(row, uid)
    expense_ids = []
    for e in body.expenses:
        if e.amount > 0:
            saved = db.insert_row("expenses", {"date": e.date or data["date"], "description": e.description.strip(),
                                               "amount": e.amount, "store": e.store.strip(), "category": "Materials",
                                               "client_id": data.get("client_id"),
                                               "item_id": row["id"] if kind not in REPEATABLE else None}, uid)
            expense_ids.append(saved["id"])
    # "Job done -> Create invoice": the task it was made from is done now
    if source and source["kind"] == "task" and kind != "task" and source["status"] != "done":
        db.update_row("items", source["id"], {"status": "done"}, uid)
    added = []
    if kind != "note":   # tasks too (owner, 2026-12-01: a task has lines with optional prices, like an invoice)
        try:   # the cards are extra: a problem there must never fail the invoice that is already saved
            added = _new_cards(row, uid)
        except Exception as e:
            log.warning("Saving cards failed: %s", e)
    # the app adds the receipt photo to these expenses next, and shows "Saved to your products: … · Undo"
    return {**_with_client_names([row], uid)[0], "expense_ids": expense_ids, "catalog_added": added}


# =====================================================================================================
# Products and services cards (§10b): made quietly at Create, no question window (owner, 2026-11-22)
# =====================================================================================================
def card_key(name: str) -> str:
    """ "  Door  installation " and "door installation" are the same card."""
    return " ".join((name or "").lower().split())


def card_line(card: dict) -> str:
    """The invoice line a card fills in: "Name, description" (the line style: details after a comma)."""
    name, desc = (card.get("name") or "").strip(), (card.get("description") or "").strip()
    return f"{name}, {desc}" if desc else name


def _new_cards(item: dict, uid: str) -> list[dict]:
    """Cards for this invoice / estimate / task's lines that aren't in the list yet (owner, 2026-12-01): every
    Product line, and every Work line with a price (a price typed = "this is my price for it"). Work without a
    price and Bought-for-the-client lines: none."""
    lines = [x for x in item.get("lines") or [] if (x.get("text") or "").strip() and x.get("kind") in ("work", "product")]
    if not lines:
        return []
    cards = db.list_rows("catalog", uid)
    # a line picked from a card reads "Name, description": that is the same card, not a new one
    known = {card_key(c["name"]) for c in cards} | {card_key(card_line(c)) for c in cards}
    added = []
    for x in lines:
        key = card_key(x["text"])
        if key in known or (x["kind"] == "work" and not float(money.cents(x.get("price"))) > 0):
            continue
        known.add(key)
        card = db.insert_row("catalog", {"kind": x["kind"], "name": x["text"].strip()[:500],
                                         "price": float(money.cents(x.get("price")))}, uid)
        added.append({"id": card["id"], "name": card["name"], "kind": card["kind"]})
    return added


class CardIn(BaseModel):
    kind: Literal["work", "product"] = "work"
    name: str = Field(..., min_length=1, max_length=500)
    description: str = Field("", max_length=1000)   # picked on an invoice: the line becomes "Name, description"
    price: float = Field(0, ge=0, le=1000000)
    cost: float = Field(0, ge=0, le=1000000)   # products: the purchase price, only for counting the profit


class CardPatch(BaseModel):
    kind: Literal["work", "product"] | None = None
    name: str | None = Field(None, min_length=1, max_length=500)
    description: str | None = Field(None, max_length=1000)
    price: float | None = Field(None, ge=0, le=1000000)
    cost: float | None = Field(None, ge=0, le=1000000)


def _card_or_404(card_id, uid) -> dict:
    row = db.get_row("catalog", card_id, uid)
    if not row:
        raise HTTPException(404, "Not found.")
    return row


@app.get("/api/catalog")
def list_cards(uid: str = Depends(auth.current_user)):
    """My products and services, by name (typing a line suggests them)."""
    return sorted(db.list_rows("catalog", uid), key=lambda c: card_key(c["name"]))


@app.post("/api/catalog", status_code=201)
def create_card(body: CardIn, uid: str = Depends(auth.current_user)):
    if card_key(body.name) in {card_key(c["name"]) for c in db.list_rows("catalog", uid)}:
        raise HTTPException(409, "This name is already in your list.")
    data = {**body.model_dump(), "name": body.name.strip(), "description": body.description.strip()}
    for optional in ("description", "cost"):
        if not data[optional]:
            data.pop(optional)   # works before these columns were added
    return db.insert_row("catalog", data, uid)


@app.patch("/api/catalog/{card_id}")
def patch_card(card_id: str, body: CardPatch, uid: str = Depends(auth.current_user)):
    _card_or_404(card_id, uid)
    data = body.model_dump(exclude_none=True)
    if "name" in data:
        data["name"] = data["name"].strip()
        if card_key(data["name"]) in {card_key(c["name"]) for c in db.list_rows("catalog", uid) if c["id"] != card_id}:
            raise HTTPException(409, "This name is already in your list.")
    if "description" in data:
        data["description"] = data["description"].strip()
    return db.update_row("catalog", card_id, data, uid)


@app.delete("/api/catalog/{card_id}", status_code=204)
def delete_card(card_id: str, uid: str = Depends(auth.current_user)):
    _card_or_404(card_id, uid)
    db.delete_row("catalog", card_id, uid)


@app.get("/api/next-number")
def get_next_number(kind: Literal["invoice", "estimate"] = "invoice", uid: str = Depends(auth.current_user)):
    used, last = _numbers_in_use(kind, uid)
    return {"number": next_number(kind, last, used)}


@app.get("/api/items/{item_id}")
def get_item(item_id: str, uid: str = Depends(auth.current_user)):
    return _with_client_names([_item_or_404(item_id, uid)], uid)[0]


class LinesText(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)


class LinesToCheck(BaseModel):
    texts: list[str] = Field(..., max_length=200)


def ai_user(uid: str = Depends(auth.current_user)) -> str:
    """THE gate for every AI request (owner, 2026-12-03: "mark everything AI so it can be switched off when the balance
    runs out"). Every /api/ai/* endpoint depends on this, and tests/test_ai_gate.py fails if one doesn't. Today it
    lets every signed-in user through; the AI balance check goes HERE later (no balance -> 402 "Your AI balance has
    run out", the app then offers Top up / Fill in by hand). Note: PDF translations (_translate in item_pdf) also
    use the AI; when the balance check exists, they must check it too or fall back to the original text."""
    return uid


@app.post("/api/ai/check")
def ai_check(body: LinesToCheck, uid: str = Depends(ai_user)):
    """Lines typed by hand, checked when the user taps Next: questions for the unclear / rude / not-work ones (§6n).
    503 when the AI isn't available (the app then just goes on)."""
    try:
        return {"questions": ai.check_lines([t[:500] for t in body.texts], _business(uid).get("trade") or "")}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.post("/api/ai/voice")
async def ai_voice(audio: UploadFile = File(...), uid: str = Depends(ai_user)):
    """Step 7: 🎤 Say it -> the words (the app puts them in the ✨ box, then makes the lines). 503 = no AI now."""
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
    """🎤 The words while he speaks (owner, 2026-12-03; live_voice.py): first {type: start, token, languages}, then
    the audio, then {type: stop}; back come {delta} pieces and the final {done}."""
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
def ai_note(body: LinesText, uid: str = Depends(ai_user)):
    """🎤 A note said by voice -> the same note, tidy (owner, 2026-12-03); the app offers it, he chooses."""
    try:
        return {"text": ai.tidy_note(body.text, _business(uid).get("trade") or "")}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.post("/api/ai/job")
def ai_job(body: LinesText, uid: str = Depends(ai_user)):
    """🎤 Say the whole job (§6v): words -> {client_name, date, lines}; the app finds the client and fills the screens."""
    try:
        return ai.describe_job(body.text, db.today_local(), _business(uid).get("trade") or "")
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.post("/api/ai/lines")
def ai_lines(body: LinesText, uid: str = Depends(ai_user)):
    """Step 7, part 1: "Describe the work and prices" -> clean lines the user then checks and edits.
    503 when the AI isn't available: the app keeps the text and the user types the lines."""
    try:
        return {"lines": ai.text_to_lines(body.text, _business(uid).get("trade") or "")}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


class PricesAsk(BaseModel):
    texts: list[str] = Field(..., min_length=1, max_length=30)
    address: str = Field("", max_length=300)   # where the job is; "" = the user's own address from Settings


class PriceAnswer(BaseModel):
    question: str = Field(..., max_length=200)
    role: str = Field("narrow", max_length=20)
    answer: str = Field(..., max_length=200)


class PriceStepAsk(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    path: list[PriceAnswer] = Field(default_factory=list, max_length=10)
    address: str = Field("", max_length=300)


def _price_area(uid: str, address: str) -> tuple[str, str]:
    biz = _business(uid)
    return address.strip() or (biz.get("address") or "").strip(), biz.get("trade") or ""


@app.post("/api/ai/prices")
def ai_prices(body: PricesAsk, uid: str = Depends(ai_user)):
    """💲 Fill in prices (§20): the listed work -> jobs with price groups and "from - to" ranges for the area.
    Back to the FIRST version, every group at once (owner, 2026-12-03: the question tree worked badly; it stays as
    /api/ai/price-step for the next attempt, not used by the app now).
    503 when the AI isn't available (the app says so and the lines stay as they are)."""
    area, trade = _price_area(uid, body.address)
    try:
        return {"jobs": ai.price_breakdown(body.texts, area, trade), "as_of": db.today_local(), "area": area}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


class TalkMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=6000)


class PriceTalkAsk(BaseModel):
    talk: list[TalkMessage] = Field(..., min_length=1, max_length=40)
    address: str = Field("", max_length=300)
    mode: Literal["list", "chat"] = "list"   # chat: the assistant chat of a new document (owner, 2026-12-03)
    doc: Literal["invoice", "estimate", "task"] = "invoice"
    help: Literal["price", "words"] = "price"   # the chat's tab: help with the price / just my words (owner, 2026-12-03)


@app.post("/api/ai/price-talk")
def ai_price_talk(body: PriceTalkAsk, uid: str = Depends(ai_user)):
    """💲 Fill in prices, version 4 (owner, 2026-12-03): the talk so far -> a list of items, each with its usual price
    range and its own short question. The app keeps the talk and sends it whole every time. 503 = no AI right now."""
    area, trade = _price_area(uid, body.address)
    try:
        reply = ai.price_talk([m.model_dump() for m in body.talk], area, trade, body.mode, body.doc, body.help)
        return {**reply, "as_of": db.today_local(), "area": area}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.post("/api/ai/chat")
def ai_chat(body: PriceTalkAsk, uid: str = Depends(ai_user)):
    """The assistant chat with the answer appearing WHILE it is written (owner, 2026-12-03; ai.chat_stream). One JSON
    object per line: {"type": "delta", "text"} pieces, then {"type": "done", message, items, proceed, as_of, area}
    (or {"type": "error", "message"} if the AI stops midway). 503 = no AI right now (before anything is sent)."""
    area, trade = _price_area(uid, body.address)
    parts = ai.chat_stream([m.model_dump() for m in body.talk], area, trade, body.doc, body.help)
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
                yield json.dumps({"type": "done", **value, "as_of": db.today_local(), "area": area}, ensure_ascii=False) + "\n"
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


@app.post("/api/ai/scope")
def ai_scope(body: PricesAsk, uid: str = Depends(ai_user)):
    """💲 Fill in prices, version 3 (owner, 2026-12-03): each job's steps (what the standard includes, for the invoice
    description), a rough range as a hint, and extra works NOT included ("didn't forget?"). 503 = no AI right now."""
    area, trade = _price_area(uid, body.address)
    try:
        return {"jobs": ai.price_scope(body.texts, area, trade), "as_of": db.today_local(), "area": area}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.post("/api/ai/price-step")
def ai_price_step(body: PriceStepAsk, uid: str = Depends(ai_user)):
    """The next question of a job's price tree after the answers so far ({step: null} = done). The app asks this in
    advance for every option of the question on screen, so a tap rarely waits."""
    area, trade = _price_area(uid, body.address)
    try:
        return {"step": ai.price_step(body.title, [p.model_dump() for p in body.path], area, trade)}
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.get("/api/items/{item_id}/related")
def related_items(item_id: str, uid: str = Depends(auth.current_user)):
    """The same job's other stages: what it was made from (estimate -> task -> invoice) and what was made from it,
    oldest first. The job card shows them behind "Linked" so the user can jump between them."""
    me = _item_or_404(item_id, uid)
    rows = {r["id"]: r for r in db.list_rows("items", uid)}
    children: dict[str, list[str]] = {}
    for r in rows.values():
        if r.get("from_item_id"):
            children.setdefault(r["from_item_id"], []).append(r["id"])
    root = me["id"]
    seen = {root}
    while rows.get(root, {}).get("from_item_id") in rows and rows[root]["from_item_id"] not in seen:
        root = rows[root]["from_item_id"]
        seen.add(root)
    found, todo = [], [root]
    done: set[str] = set()
    while todo:
        cur = todo.pop()
        if cur in done:
            continue
        done.add(cur)
        found.append(rows[cur])
        todo.extend(children.get(cur, []))
    others = sorted((r for r in found if r["id"] != me["id"]), key=lambda r: str(r.get("created_at", "")))
    return _with_client_names(others, uid)


@app.patch("/api/items/{item_id}")
def patch_item(item_id: str, body: ItemFields, scope: Literal["one", "following"] = "one",
               uid: str = Depends(auth.current_user)):
    """scope (repeating tasks and notes): "one" changes only this visit; "following" this and all next ones."""
    old = _item_or_404(item_id, uid)
    data = body.model_dump(exclude_unset=True)
    if "repeat" in data and old["kind"] not in REPEATABLE:
        raise HTTPException(400, "Only tasks and notes can repeat.")
    if old.get("series_id") and scope == "following":
        return _patch_following(old, data, uid)
    if "repeat" in data:
        if old.get("series_id"):
            data.pop("repeat")   # "only this one" keeps the series' rule
        elif data["repeat"]:     # a single task / note starts repeating from here
            return _patch_following(old, data, uid)
    if "lines" in data and data["lines"] is None:
        data["lines"] = []
    if data.get("lines"):
        data["lines"] = _carry_translations(old.get("lines") or [], data["lines"])
    if old["status"] == "paid" and data.get("status", "paid") == "paid" and set(data) - PAID_EDITABLE:
        raise HTTPException(409, "A paid invoice is locked. Undo the payment to edit it.")
    status = data.get("status") or old["status"]
    if status not in STATUSES[old["kind"]]:
        raise HTTPException(400, f"A {old['kind']} can't be '{status}'.")
    if old["kind"] in ("estimate", "invoice") and "client_id" in data and not data["client_id"]:
        raise HTTPException(400, "Please choose a client.")
    _check_links(data, uid)
    if (data.get("number") or "").strip() and data["number"].strip() != old.get("number") and old["kind"] != "task":
        _check_number(old["kind"], data["number"].strip(), uid, except_id=item_id)
    if status == "paid" and not (data.get("paid_date") or old.get("paid_date")):
        data["paid_date"] = db.today_local()
    if old["status"] == "paid" and status != "paid":   # Undo payment
        data.update(paid_date=None, payment_method="")
    if {"lines", "tax_rate"} & set(data):
        data = {k: v for k, v in _apply_totals({**old, **data}).items() if k in data or k in ("subtotal", "tax", "total")}
    if old.get("client_signature") and _signed_content(old) != _signed_content({**old, **data}):
        data.update(UNSIGNED)   # the client signed what it was before; the change needs a new signature
    data["updated_at"] = datetime.now(timezone.utc).isoformat()
    row = db.update_row("items", item_id, data, uid)
    return _with_client_names([row], uid)[0]


# ---------- the client signs the estimate on the owner's phone (owner, 2026-12-02) ----------
UNSIGNED = {"client_signature": "", "client_signed_name": "", "client_signed_at": None}


def _signed_content(item: dict) -> tuple:
    """What the client's signature covers: the work and prices, the tax, the terms, the client."""
    lines = tuple((str(line.get("text") or ""), float(line.get("qty") or 0), float(line.get("price") or 0),
                   line.get("kind") or "work", line.get("pct")) for line in item.get("lines") or [])
    return lines, float(item.get("tax_rate") or 0), item.get("terms") or "", item.get("client_id")


class ClientSignature(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    signature: str = Field(..., max_length=400_000)

    @field_validator("signature")
    @classmethod
    def _png(cls, v):
        if not v.startswith("data:image/png;base64,"):
            raise ValueError("The signature must be a picture.")
        return v


@app.post("/api/items/{item_id}/client-signature")
def sign_estimate(item_id: str, body: ClientSignature, uid: str = Depends(auth.current_user)):
    """The client approves the estimate by signing it (name + signature + when). Shown on the estimate's PDF."""
    item = _item_or_404(item_id, uid)
    if item["kind"] != "estimate":
        raise HTTPException(400, "Only an estimate is signed by the client.")
    data = {"client_signature": body.signature, "client_signed_name": body.name.strip(),
            "client_signed_at": datetime.now(timezone.utc).isoformat(),
            "status": "sent", "updated_at": datetime.now(timezone.utc).isoformat()}   # the client has seen it
    return _with_client_names([db.update_row("items", item_id, data, uid)], uid)[0]


@app.delete("/api/items/{item_id}/client-signature")
def unsign_estimate(item_id: str, uid: str = Depends(auth.current_user)):
    _item_or_404(item_id, uid)
    return _with_client_names([db.update_row("items", item_id, dict(UNSIGNED), uid)], uid)[0]


def _carry_translations(old_lines: list[dict], new_lines: list[dict]) -> list[dict]:
    """An edited line list keeps the translations of lines whose text is the same (only changed lines are redone)."""
    known = {(line.get("text") or ""): line.get("tr") for line in old_lines if line.get("tr")}
    out = []
    for line in new_lines:
        line = {k: v for k, v in line.items() if v is not None}
        if not line.get("tr") and known.get(line.get("text") or ""):
            line["tr"] = known[line.get("text") or ""]
        out.append(line)
    return out


def _translated(item: dict, lang: str, uid: str, trade: str = "") -> dict:
    """The item with its line texts in `lang` for the PDF (§9). Each line is translated once, in the trade sense
    (ai.CONTEXT), and remembered; a changed line is translated again. No AI -> the PDF keeps the user's words."""
    lines = [dict(line) for line in item.get("lines") or []]
    def fresh(line: dict) -> bool:   # a remembered translation of this very text: by the current rules, or by hand
        entry = (line.get("tr") or {}).get(lang) or {}
        return entry.get("src") == line.get("text") and (entry.get("v") == ai.TR_VERSION or entry.get("hand") is True)

    todo = [i for i, line in enumerate(lines) if line.get("text") and not fresh(line)]
    if todo:
        try:
            done = ai.translate_texts([lines[i]["text"] for i in todo], lang, trade)
            for i, text in zip(todo, done):
                lines[i]["tr"] = {**(lines[i].get("tr") or {}), lang: {"src": lines[i]["text"], "text": text, "v": ai.TR_VERSION}}
            db.update_row("items", item["id"], {"lines": lines}, uid)   # remembered (updated_at stays: not a user edit)
        except ai.AiUnavailable:
            log.warning("PDF without translation (%s)", lang)
    shown = [{**line, "text": line["tr"][lang]["text"]} if fresh(line) else line for line in lines]
    return {**item, "lines": shown}


class FixedLine(BaseModel):
    index: int = Field(..., ge=0, le=199)
    text: str = Field("", max_length=500)   # "" = back to the AI's translation


class FixedTranslation(BaseModel):
    lang: Lang
    lines: list[FixedLine] = Field(..., max_length=200)


@app.get("/api/items/{item_id}/translation")
def get_translation(item_id: str, lang: Lang, uid: str = Depends(auth.current_user)):
    """✏️ Fix translation (§6w): each line in the user's words and in `lang` (translated now if needed)."""
    item = _item_or_404(item_id, uid)
    business = _business(uid)
    shown = _translated(item, lang, uid, business.get("trade") or "")["lines"]
    original = _item_or_404(item_id, uid).get("lines") or []
    out = []
    for i, (line, mine) in enumerate(zip(shown, original)):
        if mine.get("kind") == "discount" or not (mine.get("text") or "").strip():
            continue
        entry = (mine.get("tr") or {}).get(lang) or {}
        out.append({"index": i, "text": mine["text"], "translation": line.get("text", ""), "hand": entry.get("hand") is True})
    return {"lang": lang, "lines": out}


@app.put("/api/items/{item_id}/translation")
def fix_translation(item_id: str, body: FixedTranslation, uid: str = Depends(auth.current_user)):
    """Saves the user's own wording for lines in `lang` (kept, never replaced by the AI). "" = the AI's again."""
    item = _item_or_404(item_id, uid)
    if item["status"] == "paid":
        raise HTTPException(409, "A paid invoice is locked. Undo the payment to edit it.")
    lines = [dict(line) for line in item.get("lines") or []]
    for fix in body.lines:
        if fix.index >= len(lines) or lines[fix.index].get("kind") == "discount":
            raise HTTPException(400, "That line doesn't exist.")
        line = lines[fix.index]
        tr = dict(line.get("tr") or {})
        if fix.text.strip():
            tr[body.lang] = {"src": line.get("text", ""), "text": fix.text.strip(), "v": ai.TR_VERSION, "hand": True}
        else:
            tr.pop(body.lang, None)
        line["tr"] = tr
    db.update_row("items", item_id, {"lines": lines, "updated_at": datetime.now(timezone.utc).isoformat()}, uid)
    return get_translation(item_id, body.lang, uid)


@app.get("/api/items/{item_id}/pdf")
def item_pdf(item_id: str, lang: Lang | None = None, uid: str = Depends(auth.current_user)):
    """The invoice / estimate as a PDF, in the document language (Settings) unless ?lang= is given
    ("Check in my language" asks for the user's language). The lines are translated into that language."""
    item = _item_or_404(item_id, uid)
    if item["kind"] in ("task", "note"):
        raise HTTPException(400, "A task has no PDF.")
    business = _business(uid)
    client = db.get_row("clients", item["client_id"], uid) if item.get("client_id") else None
    lang = lang or business.get("doc_language") or "en"
    pdf = invoice_pdf.build_pdf(_translated(item, lang, uid, business.get("trade") or ""), client or {}, business, lang)
    name = invoice_pdf.file_name(item, lang)
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="{name}"'})


@app.delete("/api/items/{item_id}", status_code=204)
def delete_item(item_id: str, scope: Literal["one", "following"] = "one", uid: str = Depends(auth.current_user)):
    row = _item_or_404(item_id, uid)
    if row["status"] == "paid":
        raise HTTPException(409, "A paid invoice is locked. Undo the payment to delete it.")
    if row.get("series_id") and scope == "following":   # this and all next visits, in one request
        day = str(row["date"])[:10]
        db.delete_where("items", uid, gte={"date": day}, series_id=row["series_id"])
        _end_series_before(row["series_id"], row.get("repeat"), day, uid)
        return
    db.delete_row("items", item_id, uid)


# ---------- repeating tasks and notes (§6g): every visit is its own row of one series ----------
REPEATABLE = ("task", "note")
VISIT_FIELDS = ("kind", "client_id", "time", "reminder_minutes", "title", "address", "lines", "tax_rate",
                "tax_applies_to", "subtotal", "tax", "total", "series_id", "repeat")


def _series(series_id: str, uid: str) -> list[dict]:
    return db.list_rows("items", uid, order="date", series_id=series_id)


def _end_series_before(series_id: str, rule: dict | None, day: str, uid: str) -> None:
    """The visits left before `day` now END the day before (owner, 2026-12-03: deleted repeating notes came back —
    the calendar kept making new visits from the earlier ones' "no end" rule)."""
    if not rule:
        return
    end = (date.fromisoformat(day) - timedelta(days=1)).isoformat()
    until = rule["until"] if rule.get("until") and rule["until"] <= end else end
    made = min(rule.get("made_until") or end, end)
    db.update_where("items", uid, {"repeat": {**rule, "until": until, "made_until": made}}, series_id=series_id)


def _make_visits(first: dict, uid: str, through: date | None = None) -> dict:
    """Adds the visits after `first` up to `through` (default: the first horizon) and remembers how far they go."""
    rule = first["repeat"]
    today = date.fromisoformat(db.today_local())
    through = through or rep.first_horizon(rule, today)
    after = date.fromisoformat(str(first["date"])[:10])
    rule = {**rule, "made_until": through.isoformat()}
    template = {k: first[k] for k in VISIT_FIELDS if k in first}
    db.insert_rows("items", [{**template, "repeat": rule, "date": d.isoformat(), "status": "created"}
                             for d in rep.visits(rule, after, through)], uid)
    return db.update_row("items", first["id"], {"repeat": rule}, uid)


def _extend_series(uid: str, end: str) -> None:
    """The calendar asks for dates past what was made (no end date): make the visits up to there."""
    end_d = date.fromisoformat(end)
    cap = date.fromisoformat(db.today_local()) + timedelta(days=rep.MAX_AHEAD_DAYS)
    newest: dict[str, dict] = {}
    for r in db.series_to_extend(uid, end):   # only the series made up to before `end` (usually none)
        if r.get("series_id") and r.get("repeat"):
            newest[r["series_id"]] = r   # rows come by date: the last one wins
    for sid, last in newest.items():
        rule = last["repeat"]
        made = date.fromisoformat(rule.get("made_until") or str(last["date"])[:10])
        if made >= end_d or made >= cap or (rule.get("until") and date.fromisoformat(rule["until"]) <= made):
            continue
        through = min(end_d + timedelta(days=60), cap)
        rule = {**rule, "made_until": through.isoformat()}
        template = {k: last[k] for k in VISIT_FIELDS if k in last}
        db.insert_rows("items", [{**template, "repeat": rule, "date": d.isoformat(), "status": "created"}
                                 for d in rep.visits(rule, made, through)], uid)
        db.update_where("items", uid, {"repeat": rule}, series_id=sid)


def _patch_following(old: dict, data: dict, uid: str) -> dict:
    """Change this visit and all next ones. A new date or rule restarts the series from this visit."""
    data.pop("status", None) if old.get("series_id") else None   # done / not done is per visit
    _check_links(data, uid)
    stamp = datetime.now(timezone.utc).isoformat()
    day = str(old["date"])[:10]
    if "repeat" in data or "date" in data:
        rule = data.pop("repeat") if "repeat" in data else old.get("repeat")
        if old.get("series_id"):   # the old series: the next visits not done go, the earlier ones end before this one
            db.delete_where("items", uid, gt={"date": day}, neq={"status": "done"}, series_id=old["series_id"])
            _end_series_before(old["series_id"], old.get("repeat"), day, uid)
        fields = {**data, "updated_at": stamp}
        if rule:
            start = data.get("date") or str(old["date"])[:10]
            fields.update(series_id=str(uuid.uuid4()),
                          repeat={k: rule.get(k) for k in ("every", "unit", "until")} | {"start": start})
        else:
            fields.update(series_id=None, repeat=None)
        row = db.update_row("items", old["id"], fields, uid)
        if rule:
            row = _make_visits(row, uid)
        return _with_client_names([row], uid)[0]
    if old.get("series_id"):
        db.update_where("items", uid, {**data, "updated_at": stamp}, gt={"date": day}, series_id=old["series_id"])
    row = db.update_row("items", old["id"], {**data, "updated_at": stamp}, uid)
    return _with_client_names([row], uid)[0]


# =====================================================================================================
# Expenses
# =====================================================================================================
class ExpenseFields(BaseModel):
    client_id: str | None = None
    item_id: str | None = None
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
    rows = db.list_rows("expenses", uid, order="date",
                        gte={"date": _date(start)} if start else None,
                        lte={"date": _date(end)} if end else None)
    names = {c["id"]: c["name"] for c in db.list_rows("clients", uid)} if rows else {}
    return [{**r, "client_name": names.get(r.get("client_id"), "")} for r in rows]   # the calendar shows the name


@app.post("/api/expenses", status_code=201)
def create_expense(body: ExpenseFields, uid: str = Depends(auth.current_user)):
    data = body.model_dump(exclude_none=True)
    _check_links(data, uid)
    if data.get("item_id"):
        _item_or_404(data["item_id"], uid)
    data.setdefault("date", db.today_local())
    return db.insert_row("expenses", data, uid)


@app.patch("/api/expenses/{expense_id}")
def patch_expense(expense_id: str, body: ExpenseFields, uid: str = Depends(auth.current_user)):
    _expense_or_404(expense_id, uid)
    data = body.model_dump(exclude_unset=True)
    _check_links(data, uid)
    if data.get("item_id"):
        _item_or_404(data["item_id"], uid)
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


@app.post("/api/ai/receipt")
async def ai_receipt(photo: UploadFile = File(...), uid: str = Depends(ai_user)):
    """🧾 A receipt photo -> {store, date, amount, category, description} for the user to check (§6c). 503 = no AI."""
    data, mime = await _photo(photo)
    biz = _business(uid)
    try:
        return ai.read_receipt(data, mime, db.today_local(), biz.get("trade") or "", biz.get("app_language") or "en")
    except ai.AiUnavailable as e:
        raise HTTPException(503, str(e))


@app.get("/api/expense-categories")
def expense_categories():
    return ai.EXPENSE_CATEGORIES


def looks_same(a: dict, amount: float, day: str) -> bool:
    """Counted once (§6f, step 8 part 3): the same amount (to the cent) within 3 days looks like the same receipt."""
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
    near = [x for x in db.list_rows("expenses", uid) if looks_same(x, amount, day)]
    names = {c["id"]: c["name"] for c in db.list_rows("clients", uid)} if near else {}
    numbers = {i["id"]: i.get("number") or "" for i in db.list_rows("items", uid)} if near else {}
    return [{**x, "client_name": names.get(x.get("client_id"), ""), "invoice_number": numbers.get(x.get("item_id"), "")}
            for x in near]


@app.get("/api/expenses/{expense_id}")
def get_expense(expense_id: str, uid: str = Depends(auth.current_user)):
    return _expense_or_404(expense_id, uid)


@app.post("/api/expenses/{expense_id}/photo")
async def put_expense_photo(expense_id: str, photo: UploadFile = File(...), uid: str = Depends(auth.current_user)):
    """Keeps the receipt photo with the expense (owner: proof for taxes). A new photo replaces the old one."""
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


@app.get("/api/languages")
def list_languages():
    """Every language a report can be made in (the app shows them A-Z with a search box)."""
    return languages.listing()


@app.get("/api/money/export")
def money_export_file(start: str, end: str, filter: str = "all", format: str = "pdf", lang: str | None = None,
                      uid: str = Depends(auth.current_user)):
    """📄 The Money report as PDF / CSV / Excel: the screen's filter, any period (owner, 2026-11-20)."""
    try:
        keys = money_export.parse_filters(filter)   # several at once: "received,waiting"
    except ValueError:
        raise HTTPException(422, "Unknown report filter.")
    if format not in money_export.FORMATS:
        raise HTTPException(422, "Unknown report format.")
    if lang and lang not in languages.LANGUAGES:
        raise HTTPException(422, "Unknown language.")
    data = money_report(start, end, uid)
    s, e = _date(start), _date(end)
    biz = _business(uid)
    try:
        body = money_export.build(data, keys, format, s, e, biz.get("name") or "",
                                  lang or biz.get("doc_language") or "en", biz.get("trade") or "")
    except ValueError as err:   # a PDF in a language the font can't draw yet
        raise HTTPException(422, str(err))
    name = money_export.file_name(s, e, keys, format)
    return Response(body, media_type=money_export.FORMATS[format], headers={"Content-Disposition": f'attachment; filename="{name}"'})


@app.get("/api/money")
def money_report(start: str, end: str, uid: str = Depends(auth.current_user)):
    """The Money screen (§10): received, waiting, expenses, profit, set aside for taxes, and the list."""
    try:
        s, e = _date(start), _date(end)
    except ValueError:
        raise HTTPException(422, "Bad date.")
    if not s or not e or s > e:
        raise HTTPException(422, "Bad period.")
    paid = db.list_rows("items", uid, kind="invoice", status="paid", gte={"paid_date": s}, lte={"paid_date": e})
    names = {c["id"]: c["name"] for c in db.list_rows("clients", uid)}
    waiting = [{**x, "client_name": names.get(x.get("client_id"), "")}
               for x in db.list_rows("items", uid, kind="invoice", status="requested")]
    spent = [{**x, "client_name": names.get(x.get("client_id"), "")}
             for x in db.list_rows("expenses", uid, gte={"date": s}, lte={"date": e})]
    paid = [{**x, "client_name": names.get(x.get("client_id"), "")} for x in paid]
    pct = _business(uid).get("tax_setaside_pct", 0)
    return money.report(paid, waiting, spent, pct, db.today_local())


@app.delete("/api/expenses/{expense_id}", status_code=204)
def delete_expense(expense_id: str, uid: str = Depends(auth.current_user)):
    row = _expense_or_404(expense_id, uid)
    db.delete_row("expenses", expense_id, uid)
    if row.get("photo_url"):
        try:
            db.delete_receipt(uid, row["photo_url"])
        except Exception as e:
            log.warning("receipt photo not removed: %s", e)
