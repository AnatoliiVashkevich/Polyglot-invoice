"""money_export.py - the Money report as PDF, CSV or Excel (step 8, owner 2026-11-20).

Grouped by type (Received / Waiting for money / Expenses), then by category (expenses), payment method (payments)
or late / not late (waiting), each group with a subtotal (owner, 2026-11-20).

The report shows what the Money screen shows for the chosen filter (All / Received / Waiting / General expenses /
Client expenses) and period: the summary numbers, then the rows. Sales tax has its own column (§7: it's owed to the
state, not income). Language (owner, 2026-11-21): chosen in the report window; fixed words from report_i18n.py, the
user's own words (what was bought, payment method) translated by the AI (kept as written if the AI is not available).
"""
import csv
import logging
from io import BytesIO, StringIO
from xml.sax.saxutils import escape

from report_i18n import words

log = logging.getLogger("polyglot")
EN = words("en")

FILTERS = {"all": "Payments and expenses", "received": "Received", "waiting": "Waiting for money",
           "general": "General expenses", "clients": "Client expenses"}
FORMATS = {"pdf": "application/pdf", "csv": "text/csv",
           "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
COLUMNS = ["Date", "Type", "Client / Store", "Number", "Category / Method", "What", "Sales tax", "Amount"]
# the PDF has no "Category / Method" column (owner, 2026-12-01: it repeated the group above it — payments are
# grouped by method, expenses by category — and pushed Sales tax onto Amount). CSV / Excel keep every column.
PDF_COLUMNS = [c for c in COLUMNS if c != "Category / Method"]


def pdf_cells(cells: list, L=EN) -> list:
    """A row without the Category / Method cell; a waiting row's "due …" goes to What (no group says it)."""
    what = cells[5] or (cells[4] if cells[1] == L("Waiting") else "")
    return cells[:4] + [what] + cells[6:]


def parse_filters(flt: str) -> list[str]:
    """"received,waiting" -> ["received", "waiting"]; "all" / "" -> []. ValueError for an unknown one."""
    keys = [k.strip() for k in (flt or "").split(",") if k.strip() and k.strip() != "all"]
    if any(k not in FILTERS or k == "all" for k in keys):
        raise ValueError("unknown filter")
    return keys


def _fits(e: dict, f: str) -> bool:
    if f == "received":
        return e["type"] == "payment"
    if f == "general":
        return e["type"] == "expense" and not e.get("client_id")
    return f == "clients" and e["type"] == "expense" and bool(e.get("client_id"))


def rows_for(report: dict, keys: list[str]) -> list[dict]:
    """The rows for the filters that are on (several = their rows together; the same rule as money-filter.ts)."""
    entries = report["entries"]
    if not keys:
        return entries
    rows = [e for e in entries if any(_fits(e, f) for f in keys)]
    if "waiting" not in keys:
        return rows
    if not rows:
        return report["waiting_entries"]
    return sorted(rows + report["waiting_entries"], key=lambda e: e["date"], reverse=True)


def title_of(keys: list[str], L=EN) -> str:
    return " + ".join(L(FILTERS[k]) for k in keys) if keys else L(FILTERS["all"])


def _cells(e: dict, L=EN) -> list:
    kind = L({"payment": "Payment", "expense": "Expense", "waiting": "Waiting"}.get(e["type"], e["type"]))
    if e["type"] == "expense":
        who = e.get("title") or ""
        if e.get("client_name"):
            whom = L("for {name}").format(name=e["client_name"])
            who = f"{who} ({whom})" if who else whom
        return [e["date"], kind, who, "", L(e.get("category") or ""), e.get("description") or "", "", e["amount"]]
    late = L(" (late)") if e.get("late") else ""
    due = L("due {date}").format(date=e["due_date"]) + late if e.get("due_date") else ""
    return [e["date"], kind, e.get("title") or "", e.get("number") or "", e.get("method") or due, "",
            e.get("tax") or "", e["amount"]]


def summary_lines(report: dict, L=EN) -> list[tuple[str, float]]:
    return [(L("Received"), report["received"]), (L("Sales tax collected (owed to the state)"), report["sales_tax"]),
            (L("Expenses"), report["expenses"]), ("  " + L("General business"), report["expenses_general"]),
            ("  " + L("For clients"), report["expenses_clients"]),
            # the PRODUCTS block (§10b): apart from work and expenses
            *([(L("Products sold"), report["products_sold"]), ("  " + L("Products: purchase cost"), report["products_cost"]),
               ("  " + L("Profit from products"), report["products_profit"])] if report.get("products_sold") else []),
            (L("Profit"), report["profit"]),
            (L("Set aside for taxes ({pct}%)").format(pct=f"{report['setaside_pct']:g}"), report["set_aside"]),
            (L("Waiting for money (all unpaid invoices, any date)"), report["waiting"])]


def file_name(start: str, end: str, keys: list[str], fmt: str) -> str:
    name = "-and-".join(FILTERS[k] for k in keys) if keys else FILTERS["all"]
    return f"money-{name.lower().replace(' ', '-')}-{start}-to-{end}.{fmt}"


TYPES = [("payment", "Received"), ("waiting", "Waiting for money"), ("expense", "Expenses")]


def _sub(e: dict) -> str:
    """The second level (owner, 2026-11-20): expenses by category, payments by how they paid, waiting by late or not."""
    if e["type"] == "expense":
        return e.get("category") or "Other"
    if e["type"] == "waiting":
        return "Late" if e.get("late") else "Not late yet"
    return e.get("method") or "Payment method not set"


def _sub_order(kind: str, name: str):
    if kind == "expense":
        from ai import EXPENSE_CATEGORIES
        return (EXPENSE_CATEGORIES.index(name) if name in EXPENSE_CATEGORIES else 99, name)
    if kind == "waiting":
        return (0 if name == "Late" else 1, name)
    return (1 if name == "Payment method not set" else 0, name.lower())


def _sum(es: list[dict], key: str) -> float:
    return round(sum(float(e.get(key) or 0) for e in es), 2)


def grouped(entries: list[dict], L=EN) -> list[tuple[str, list]]:
    """Rows grouped by type, then by the second level, each with a subtotal; oldest first inside a group.
    -> [(style, cells)], style = group | sub | row | subtotal | total."""
    lines: list[tuple[str, list]] = []
    for kind, title in TYPES:
        es = [e for e in entries if e["type"] == kind]
        if not es:
            continue
        lines.append(("group", [L(title)]))
        for name in sorted({_sub(e) for e in es}, key=lambda n: _sub_order(kind, n)):
            part = sorted((e for e in es if _sub(e) == name), key=lambda e: e["date"])
            shown = L(name)
            lines.append(("sub", [shown]))
            lines += [("row", _cells(e, L)) for e in part]
            lines.append(("subtotal", ["", "", L("{name}: total").format(name=shown), "", "", "",
                                       _sum(part, "tax") or "", _sum(part, "amount")]))
        lines.append(("total", ["", "", L("{name}: total").format(name=L(title)), "", "", "",
                                _sum(es, "tax") or "", _sum(es, "amount")]))
    return lines


def _own_words(entries: list[dict], lang: str, trade: str) -> list[dict]:
    """The user's own words (what was bought, the payment method) in the report's language, by the AI.
    Without the AI they stay as written: a report is never blocked by a translation."""
    import ai
    texts = sorted({t for e in entries for t in (e.get("description"), e.get("method")) if t})
    if not texts:
        return entries
    try:
        done = dict(zip(texts, ai.translate_texts(texts, lang, trade, strict=False)))   # "Zelle" stays Latin: fine
    except ai.AiUnavailable as err:
        log.warning("report not translated: %s", err)
        return entries
    return [{**e, **{k: done.get(e[k], e[k]) for k in ("description", "method") if e.get(k)}} for e in entries]


def build(report: dict, keys: list[str], fmt: str, start: str, end: str, business: str,
          lang: str = "en", trade: str = "") -> bytes:
    from languages import LANGUAGES
    if fmt == "pdf" and not LANGUAGES.get(lang, ("", "", True))[2]:
        raise ValueError("PDF in this language isn't ready yet. Please choose Excel or CSV.")
    L = words(lang, trade)
    lines = grouped(_own_words(rows_for(report, keys), lang, trade), L)
    title = f"{business + ' - ' if business else ''}{L('Money report')}: {title_of(keys, L)}"
    period = L("{start} to {end}").format(start=start, end=end)
    if fmt == "csv":
        return _csv(report, lines, title, period, L)
    if fmt == "xlsx":
        return _xlsx(report, lines, title, period, L)
    return _pdf(report, lines, title, period, L)


def _csv(report, lines, title, period, L=EN) -> bytes:
    out = StringIO()
    w = csv.writer(out)
    w.writerow([title])
    w.writerow([L("Period"), period])
    w.writerow([])
    for label, value in summary_lines(report, L):
        w.writerow([label.strip(), f"{value:.2f}"])
    w.writerow([])
    w.writerow([L(c) for c in COLUMNS])
    for style, cells in lines:
        if style == "sub":
            cells = ["", cells[0]]
        w.writerow([f"{c:.2f}" if isinstance(c, float) else c for c in cells])
        if style == "total":
            w.writerow([])
    return ("\ufeff" + out.getvalue()).encode("utf-8")   # the BOM lets Excel open Cyrillic names correctly


def _xlsx(report, lines, title, period, L=EN) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = "Money report"
    ws.append([title])
    ws["A1"].font = Font(bold=True, size=14)
    ws.append([L("Period"), period])
    ws.append([])
    for label, value in summary_lines(report, L):
        ws.append([label.strip(), value])
        ws.cell(ws.max_row, 2).number_format = "$#,##0.00"
    ws.append([])
    ws.append([L(c) for c in COLUMNS])
    for cell in ws[ws.max_row]:
        cell.font = Font(bold=True)
    grey = PatternFill("solid", fgColor="EEEEEE")
    for style, cells in lines:
        if style == "sub":
            cells = ["", cells[0]]
        ws.append([c if c != "" else None for c in cells])
        row = ws.max_row
        if style == "group":
            ws.cell(row, 1).font = Font(bold=True, size=12)
            for col in range(1, 9):
                ws.cell(row, col).fill = grey
        elif style in ("sub", "subtotal", "total"):
            for col in range(1, 9):
                ws.cell(row, col).font = Font(bold=True, italic=style == "sub")
        for col in (7, 8):
            ws.cell(row, col).number_format = "$#,##0.00"
        if style == "total":
            ws.append([])
    for col, width in zip("ABCDEFGH", (12, 18, 30, 12, 20, 30, 11, 12)):
        ws.column_dimensions[col].width = width
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _usd(v) -> str:
    if v in ("", None):
        return ""
    return f"-${abs(v):,.2f}" if v < 0 else f"${v:,.2f}"


def _pdf(report, lines, title, period, L=EN) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    from invoice_pdf import fonts

    regular, bold = fonts()
    small = ParagraphStyle("s", fontName=regular, fontSize=8, leading=10)
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=0.5 * inch, rightMargin=0.5 * inch,
                            topMargin=0.5 * inch, bottomMargin=0.5 * inch, title=title)
    story = [Paragraph(escape(title), ParagraphStyle("t", fontName=bold, fontSize=15, leading=19)),
             Paragraph(escape(f"{L('Period')}: {period}"), ParagraphStyle("p", fontName=regular, fontSize=10, leading=14)),
             Spacer(1, 10)]
    # long words (French, German…) wrap instead of running into each other; the table fits the page exactly
    summary = Table([[Paragraph(escape(label.strip()), ParagraphStyle("sl", fontName=bold if i == 5 else regular, fontSize=9,
                                                                       leading=11, leftIndent=12 if label.startswith(" ") else 0)),
                      _usd(value)] for i, (label, value) in enumerate(summary_lines(report, L))],
                    colWidths=[4.6 * inch, 1.3 * inch], hAlign="LEFT")
    summary.setStyle(TableStyle([("FONT", (0, 0), (-1, -1), regular, 9), ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                                 ("FONT", (0, 5), (-1, 5), bold, 9), ("LINEABOVE", (0, 5), (-1, 5), 0.5, colors.grey)]))
    story += [summary, Spacer(1, 14)]
    if not lines:
        story.append(Paragraph(escape(L("Nothing in this period.")), small))
        doc.build(story)
        return buf.getvalue()
    head = ParagraphStyle("h", fontName=bold, fontSize=8, leading=9.5)
    head_right = ParagraphStyle("hr", parent=head, alignment=2)
    data = [[Paragraph(escape(L(c)), head_right if j >= 5 else head) for j, c in enumerate(PDF_COLUMNS)]]
    styles = [("FONT", (0, 0), (-1, 0), bold, 8), ("FONT", (0, 1), (-1, -1), regular, 8),
              ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F2F2F2")), ("ALIGN", (5, 0), (-1, -1), "RIGHT"),
              ("VALIGN", (0, 0), (-1, -1), "TOP")]
    for style, cells in lines:
        i = len(data)
        if style == "group":
            data.append([cells[0]] + [""] * 6)
            styles += [("SPAN", (0, i), (-1, i)), ("FONT", (0, i), (-1, i), bold, 10),
                       ("BACKGROUND", (0, i), (-1, i), colors.HexColor("#E8E8E8")), ("TOPPADDING", (0, i), (-1, i), 6)]
        elif style == "sub":
            data.append(["", cells[0]] + [""] * 5)
            styles += [("SPAN", (1, i), (-1, i)), ("FONT", (0, i), (-1, i), bold, 8.5)]
        elif style == "row":
            data.append([Paragraph(escape(str(c)), small) if j in (2, 4) else (_usd(c) if j >= 5 else c)
                         for j, c in enumerate(pdf_cells(cells, L))])
            styles.append(("LINEBELOW", (0, i), (-1, i), 0.25, colors.HexColor("#DDDDDD")))
        else:   # subtotal / total
            data.append(["", "", cells[2], "", "", _usd(cells[6]), _usd(cells[7])])
            styles += [("SPAN", (2, i), (4, i)), ("FONT", (0, i), (-1, i), bold, 8.5 if style == "subtotal" else 9.5),
                       ("ALIGN", (2, i), (4, i), "RIGHT")]
            if style == "total":
                styles.append(("LINEABOVE", (0, i), (-1, i), 0.75, colors.black))
    widths = [0.75, 0.75, 1.65, 0.75, 1.8, 0.85, 0.95]   # = 7.5 in, the page between the margins
    table = Table(data, colWidths=[w * inch for w in widths], repeatRows=1)
    table.setStyle(TableStyle(styles))
    story.append(table)
    doc.build(story)
    return buf.getvalue()
