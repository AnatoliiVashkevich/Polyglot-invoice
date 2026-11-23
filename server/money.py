"""money.py - invoice math with exact cents (Decimal, never float).

Lines: [{text, qty, price, kind: "work" | "material" | "product" | "discount", pct?}]
    kinds (§10b): work = my labor · material = "Bought for the client" (the store already charged the tax) ·
                  product = my own item at my price (sales tax is added)
    subtotal = sum(qty x price) of all lines but the discount
    discount = a "discount" line (§6o): pct% of the subtotal, or a fixed amount; never more than the subtotal (<= 0)
    tax      = taxable x rate%   taxable = the Product lines only, after the discount (shared proportionally),
               0 when the rate is 0 (one rate for the whole invoice)
    total    = subtotal + discount + tax
"""
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

CENT = Decimal("0.01")
ZERO = Decimal("0")


def dec(value) -> Decimal:
    try:
        return Decimal(str(value if value not in (None, "") else 0))
    except InvalidOperation:
        return ZERO


def cents(value) -> Decimal:
    return dec(value).quantize(CENT, rounding=ROUND_HALF_UP)


def line_amount(line: dict) -> Decimal:
    return cents(dec(line.get("qty", 1)) * dec(line.get("price")))


def discount_amount(line: dict, subtotal: Decimal) -> Decimal:
    """A discount line -> its amount (<= 0): pct% of the subtotal, else its fixed amount."""
    if line.get("pct") not in (None, ""):
        return -cents(subtotal * dec(line["pct"]) / 100)
    return -abs(line_amount(line))


def totals(lines: list[dict], tax_rate=0) -> dict:
    """{"subtotal", "discount", "tax", "total"} as Decimals rounded to cents."""
    items = [x for x in lines if x.get("kind") != "discount"]
    subtotal = sum((line_amount(x) for x in items), ZERO)
    first = next((x for x in lines if x.get("kind") == "discount"), None)   # one discount per invoice
    discount = discount_amount(first, subtotal) if first else ZERO
    discount = max(discount, -max(subtotal, ZERO))   # never below zero in total
    products = sum((line_amount(x) for x in items if x.get("kind") == "product"), ZERO)
    taxable = products * (subtotal + discount) / subtotal if subtotal > 0 else products
    tax = cents(taxable * dec(tax_rate) / 100)
    return {"subtotal": cents(subtotal), "discount": cents(discount), "tax": tax, "total": cents(subtotal + discount + tax)}


def products_of(invoice: dict) -> tuple[Decimal, Decimal]:
    """(sold, purchase cost) of an invoice's Product lines (§10b). sold = after the discount (shared like the tax),
    without sales tax; cost = qty x the purchase price copied from the card when it was sold (0 when unknown)."""
    lines = invoice.get("lines") or []
    items = [x for x in lines if x.get("kind") != "discount"]
    products = [x for x in items if x.get("kind") == "product"]
    if not products:
        return ZERO, ZERO
    t = totals(lines)
    share = (t["subtotal"] + t["discount"]) / t["subtotal"] if t["subtotal"] > 0 else Decimal(1)
    sold = cents(sum((line_amount(x) for x in products), ZERO) * share)
    cost = sum((cents(dec(x.get("qty", 1)) * dec(x.get("cost"))) for x in products), ZERO)
    return sold, cost


def report(paid: list[dict], waiting: list[dict], expenses: list[dict], setaside_pct=0, today: str = "") -> dict:
    """The Money screen for a period (product-decisions.md §10, step 8).

    paid     = invoices paid in the period (by paid_date); waiting = every invoice still waiting for money (any date)
    received = what came in (totals); sales tax collected is owed to the state: NOT income, NOT profit (§7)
    products = the PRODUCTS block (§10b): sold · purchase cost (from the cards) · profit; products are never expenses
    profit   = received - sales tax - expenses - products' purchase cost;  set aside = profit x % from Settings
    entries  = payments (+) and expenses (-), newest first; waiting_entries = who still owes, late first
    """
    received = sum((cents(i.get("total")) for i in paid), ZERO)
    sales_tax = sum((cents(i.get("tax")) for i in paid), ZERO)
    spent = sum((cents(e.get("amount")) for e in expenses), ZERO)
    sold_cost = [products_of(i) for i in paid]
    products_sold = sum((s for s, _ in sold_cost), ZERO)
    products_cost = sum((c for _, c in sold_cost), ZERO)
    profit = received - sales_tax - spent - products_cost
    set_aside = cents(max(profit, ZERO) * dec(setaside_pct) / 100)
    entries = [{"type": "payment", "id": i["id"], "date": str(i.get("paid_date") or i.get("date") or ""),
                "title": i.get("client_name") or "", "number": i.get("number") or "", "method": i.get("payment_method") or "",
                "tax": float(cents(i.get("tax"))), "amount": float(cents(i.get("total")))} for i in paid]
    entries += [{"type": "expense", "id": e["id"], "date": str(e.get("date") or ""),
                 "title": e.get("store") or e.get("description") or e.get("category") or "",
                 "number": "", "method": "", "client_name": e.get("client_name") or "", "item_id": e.get("item_id"),
                 "client_id": e.get("client_id"), "category": e.get("category") or "", "description": e.get("description") or "",
                 "amount": -float(cents(e.get("amount")))} for e in expenses]
    entries.sort(key=lambda x: x["date"], reverse=True)
    return {
        "received": float(received),
        "sales_tax": float(sales_tax),
        "expenses": float(spent),
        # split (owner, 2026-11-20): general business vs bought for a client's job
        "expenses_general": float(sum((cents(e.get("amount")) for e in expenses if not e.get("client_id")), ZERO)),
        "expenses_clients": float(sum((cents(e.get("amount")) for e in expenses if e.get("client_id")), ZERO)),
        "products_sold": float(products_sold),
        "products_cost": float(products_cost),
        "products_profit": float(products_sold - products_cost),
        "profit": float(profit),
        "setaside_pct": float(dec(setaside_pct)),
        "set_aside": float(set_aside),
        "waiting": float(sum((cents(i.get("total")) for i in waiting), ZERO)),
        "waiting_count": len(waiting),
        "overdue_count": sum(1 for i in waiting if today and i.get("due_date") and str(i["due_date"]) < today),
        "entries": entries,
        # tap Waiting -> who still owes: every invoice sent and not paid, the late ones (and the oldest) first
        "waiting_entries": sorted(
            ({"type": "waiting", "id": i["id"], "date": str(i.get("date") or ""), "due_date": str(i.get("due_date") or ""),
              "title": i.get("client_name") or "", "number": i.get("number") or "", "method": "",
              "late": bool(today and i.get("due_date") and str(i["due_date"]) < today),
              "amount": float(cents(i.get("total")))} for i in waiting),
            key=lambda x: (not x["late"], x["date"])),
    }
