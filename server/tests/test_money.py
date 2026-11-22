"""Invoice math: exact cents, sales tax on the Product lines only (§10b)."""
from decimal import Decimal as D

from money import totals

LINES = [
    {"text": "Single swing door", "qty": 2, "price": 200, "kind": "work"},
    {"text": "Double swing door", "qty": 1, "price": 300, "kind": "work"},
    {"text": "Materials", "qty": 1, "price": 64.50, "kind": "material"},
]


def test_no_tax_by_default():
    assert totals(LINES) == {"subtotal": D("764.50"), "discount": D("0.00"), "tax": D("0.00"), "total": D("764.50")}


def test_tax_on_product_lines_only():
    # §10b: only "Product" lines are taxed; work and "Bought for the client" (the store already charged it) are not
    assert totals(LINES, 7)["tax"] == D("0.00")
    t = totals(LINES + [{"text": "Vanity cabinet", "qty": 1, "price": 64.50, "kind": "product"}], 7)
    assert t["tax"] == D("4.52") and t["total"] == D("833.52")


def test_cents_are_exact():
    # 3 x 0.10 must be 0.30, not 0.30000000000000004
    assert totals([{"qty": 3, "price": 0.1}])["total"] == D("0.30")
    assert totals([{"qty": 1, "price": 10, "kind": "product"}], 6.5)["tax"] == D("0.65")


def test_empty_and_odd_values():
    assert totals([])["total"] == D("0.00")
    assert totals([{"qty": "", "price": None}])["total"] == D("0.00")
    assert totals([{"price": 50}])["total"] == D("50.00")   # qty defaults to 1


# ---------- a discount (§6o) ----------
WORK = [{"text": "Install doors", "qty": 2, "price": 200, "kind": "work"}, {"text": "Hinges", "qty": 1, "price": 100, "kind": "material"}]


def test_a_percent_discount_comes_off_the_subtotal():
    t = totals(WORK + [{"kind": "discount", "pct": 10, "text": "Returning client"}])
    assert (t["subtotal"], t["discount"], t["total"]) == (D("500.00"), D("-50.00"), D("450.00"))


def test_a_fixed_discount_and_never_below_zero():
    assert totals(WORK + [{"kind": "discount", "qty": 1, "price": 75}])["discount"] == D("-75.00")      # sign doesn't matter
    assert totals(WORK + [{"kind": "discount", "qty": 1, "price": -75}])["total"] == D("425.00")
    assert totals(WORK + [{"kind": "discount", "qty": 1, "price": 9999}])["total"] == D("0.00")


def test_sales_tax_is_counted_after_the_discount():
    # the discount is shared: the product 100 -> 90 taxable, x 7% = 6.30
    lines = [WORK[0], {**WORK[1], "kind": "product"}, {"kind": "discount", "pct": 10}]
    t = totals(lines, 7)
    assert (t["tax"], t["total"]) == (D("6.30"), D("456.30"))
