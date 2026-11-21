"""money_export.py - the Money report as PDF, CSV or Excel (step 8, owner 2026-11-20).

The report shows what the Money screen shows for the chosen filter (All / Received / Waiting / General expenses /
Client expenses) and period: the summary numbers, then the rows. Sales tax has its own column (§7: it's owed to the
state, not income). Labels are in English for now (the accountant's language; translations come with step 9).
"""
import csv
from io import BytesIO, StringIO
from xml.sax.saxutils import escape

FILTERS = {"all": "Payments and expenses", "received": "Received", "waiting": "Waiting for money",
           "general": "General expenses", "clients": "Client expenses"}
FORMATS = {"pdf": "application/pdf", "csv": "text/csv",
           "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
COLUMNS = ["Date", "Type", "Client / Store", "Number", "Category / Method", "What", "Sales tax", "Amount"]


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


def title_of(keys: list[str]) -> str:
    return " + ".join(FILTERS[k] for k in keys) if keys else FILTERS["all"]


def _cells(e: dict) -> list:
    kind = {"payment": "Payment", "expense": "Expense", "waiting": "Waiting"}.get(e["type"], e["type"])
    if e["type"] == "expense":
        who = e.get("title") or ""
        if e.get("client_name"):
            who = f"{who} (for {e['client_name']})" if who else f"for {e['client_name']}"
        return [e["date"], kind, who, "", e.get("category") or "", e.get("description") or "", "", e["amount"]]
    late = " (late)" if e.get("late") else ""
    due = f"due {e['due_date']}{late}" if e.get("due_date") else ""
    return [e["date"], kind, e.get("title") or "", e.get("number") or "", e.get("method") or due, "",
            e.get("tax") or "", e["amount"]]


def summary_lines(report: dict) -> list[tuple[str, float]]:
    return [("Received", report["received"]), ("Sales tax collected (owed to the state)", report["sales_tax"]),
            ("Expenses", report["expenses"]), ("  General business", report["expenses_general"]),
            ("  For clients", report["expenses_clients"]), ("Profit", report["profit"]),
            (f"Set aside for taxes ({report['setaside_pct']:g}%)", report["set_aside"]),
            ("Waiting for money (all unpaid invoices, any date)", report["waiting"])]


def file_name(start: str, end: str, keys: list[str], fmt: str) -> str:
    name = "-and-".join(FILTERS[k] for k in keys) if keys else FILTERS["all"]
    return f"money-{name.lower().replace(' ', '-')}-{start}-to-{end}.{fmt}"


def build(report: dict, keys: list[str], fmt: str, start: str, end: str, business: str) -> bytes:
    rows = [_cells(e) for e in rows_for(report, keys)]
    title = f"{business + ' - ' if business else ''}Money report: {title_of(keys)}"
    period = f"{start} to {end}"
    if fmt == "csv":
        return _csv(report, rows, title, period)
    if fmt == "xlsx":
        return _xlsx(report, rows, title, period)
    return _pdf(report, rows, title, period)


def _csv(report, rows, title, period) -> bytes:
    out = StringIO()
    w = csv.writer(out)
    w.writerow([title])
    w.writerow(["Period", period])
    w.writerow([])
    for label, value in summary_lines(report):
        w.writerow([label.strip(), f"{value:.2f}"])
    w.writerow([])
    w.writerow(COLUMNS)
    for r in rows:
        w.writerow([f"{c:.2f}" if isinstance(c, float) else c for c in r])
    return ("﻿" + out.getvalue()).encode("utf-8")   # the BOM lets Excel open Cyrillic names correctly


def _xlsx(report, rows, title, period) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Font

    wb = Workbook()
    ws = wb.active
    ws.title = "Money report"
    ws.append([title])
    ws["A1"].font = Font(bold=True, size=14)
    ws.append(["Period", period])
    ws.append([])
    for label, value in summary_lines(report):
        ws.append([label.strip(), value])
        ws.cell(ws.max_row, 2).number_format = "$#,##0.00"
    ws.append([])
    ws.append(COLUMNS)
    for cell in ws[ws.max_row]:
        cell.font = Font(bold=True)
    for r in rows:
        ws.append([c if c != "" else None for c in r])
        for col in (7, 8):
            ws.cell(ws.max_row, col).number_format = "$#,##0.00"
    for col, width in zip("ABCDEFGH", (12, 10, 28, 12, 20, 30, 11, 12)):
        ws.column_dimensions[col].width = width
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _usd(v) -> str:
    if v in ("", None):
        return ""
    return f"-${abs(v):,.2f}" if v < 0 else f"${v:,.2f}"


def _pdf(report, rows, title, period) -> bytes:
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
             Paragraph(escape(f"Period: {period}"), ParagraphStyle("p", fontName=regular, fontSize=10, leading=14)),
             Spacer(1, 10)]
    summary = Table([[label, _usd(value)] for label, value in summary_lines(report)], colWidths=[3.6 * inch, 1.3 * inch])
    summary.setStyle(TableStyle([("FONT", (0, 0), (-1, -1), regular, 9), ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                                 ("FONT", (0, 5), (-1, 5), bold, 9), ("LINEABOVE", (0, 5), (-1, 5), 0.5, colors.grey)]))
    story += [summary, Spacer(1, 14)]
    if rows:
        data = [COLUMNS] + [[Paragraph(escape(str(c)), small) if i in (2, 4, 5) else (_usd(c) if i >= 6 else c)
                             for i, c in enumerate(r)] for r in rows]
        widths = [0.75, 0.65, 1.6, 0.75, 1.15, 1.6, 0.7, 0.8]
        table = Table(data, colWidths=[w * inch for w in widths], repeatRows=1)
        table.setStyle(TableStyle([
            ("FONT", (0, 0), (-1, 0), bold, 8), ("FONT", (0, 1), (-1, -1), regular, 8),
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F2F2F2")), ("ALIGN", (6, 0), (-1, -1), "RIGHT"),
            ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#DDDDDD"))]))
        story.append(table)
    else:
        story.append(Paragraph("Nothing in this period.", small))
    doc.build(story)
    return buf.getvalue()
