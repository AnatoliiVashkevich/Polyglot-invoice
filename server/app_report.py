"""app_report.py - «Создать отчёт» on the Money screen (owner, 2026-12-14): "в отчетах… можно доходы, расходы
выбрать, период. Но не надо вот эти плашки всякие, просто даты… Ну и форматы… PDF, CSV… Excel", then "помимо
доходов, расходов… клиентские карточки… всю информацию, по сути, из приложения. График вот этот работы. Со
статусами и со всем остальным".

What goes in (any of the four):
  income    the jobs paid in the period, by the day paid (a job done for free is not income)
  expenses  the expenses of the period, by their day
  jobs      every task of the period, by its day: the status, the pay-by day, the day paid
  clients   every client's card, whatever the period
The file: PDF (to read or print; landscape, the job schedule is wide), Excel (a sheet each) or CSV (one table after
another). The fixed words are in the app's language; the user's own words (what was done, the store) stay as written.
"""
import csv
from io import BytesIO, StringIO
from xml.sax.saxutils import escape

from languages import LANGUAGES
from report_i18n import REPORT_I18N

PARTS = ("income", "expenses", "jobs", "clients")
FORMATS = {"pdf": "application/pdf", "csv": "text/csv",
           "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}

# the words the Money report (report_i18n.py) doesn't have; the app's own words where the app shows them
WORDS: dict[str, dict[str, str]] = {
    "ru": {
        "Report": "Отчёт", "Summary": "Итоги", "Received": "Получено", "Spent": "Потрачено", "Earned": "Заработано",
        "Income": "Доходы", "Expenses": "Расходы", "Job schedule": "График работ", "Clients": "Клиенты",
        "Paid on": "Оплачено", "Client": "Клиент", "Job": "Работа", "Store": "Магазин", "Category": "Категория",
        "For client": "Для клиента", "Time": "Время", "Where": "Где", "Status": "Статус", "Pay by": "Оплатить до",
        "Scheduled": "Запланировано", "Waiting for payment": "Жду оплату", "Late": "Просрочено", "Paid": "Оплачено",
        "No charge": "Без оплаты", "Name": "Имя", "Phone": "Телефон", "Email": "Email", "Address": "Адрес",
        "Other addresses": "Другие адреса", "Language": "Язык", "Notes": "Заметки", "Total": "Итого",
        "No clients yet.": "Клиентов пока нет.",
    },
    "uk": {
        "Report": "Звіт", "Summary": "Підсумки", "Received": "Отримано", "Spent": "Витрачено", "Earned": "Зароблено",
        "Income": "Доходи", "Expenses": "Витрати", "Job schedule": "Графік робіт", "Clients": "Клієнти",
        "Paid on": "Оплачено", "Client": "Клієнт", "Job": "Робота", "Store": "Магазин", "Category": "Категорія",
        "For client": "Для клієнта", "Time": "Час", "Where": "Де", "Status": "Статус", "Pay by": "Сплатити до",
        "Scheduled": "Заплановано", "Waiting for payment": "Чекаю оплату", "Late": "Прострочено", "Paid": "Оплачено",
        "No charge": "Без оплати", "Name": "Ім'я", "Phone": "Телефон", "Email": "Email", "Address": "Адреса",
        "Other addresses": "Інші адреси", "Language": "Мова", "Notes": "Нотатки", "Total": "Разом",
        "No clients yet.": "Клієнтів ще немає.",
    },
    "es": {
        "Report": "Informe", "Summary": "Resumen", "Received": "Recibido", "Spent": "Gastado", "Earned": "Ganado",
        "Income": "Ingresos", "Expenses": "Gastos", "Job schedule": "Agenda de trabajos", "Clients": "Clientes",
        "Paid on": "Pagado el", "Client": "Cliente", "Job": "Trabajo", "Store": "Tienda", "Category": "Categoría",
        "For client": "Para el cliente", "Time": "Hora", "Where": "Dónde", "Status": "Estado", "Pay by": "Pagar antes del",
        "Scheduled": "Programado", "Waiting for payment": "Esperando el pago", "Late": "Atrasado", "Paid": "Pagado",
        "No charge": "Sin cargo", "Name": "Nombre", "Phone": "Teléfono", "Email": "Correo", "Address": "Dirección",
        "Other addresses": "Otras direcciones", "Language": "Idioma", "Notes": "Notas", "Total": "Total",
        "No clients yet.": "Aún no hay clientes.",
    },
    "pt": {
        "Report": "Relatório", "Summary": "Resumo", "Received": "Recebido", "Spent": "Gasto", "Earned": "Ganho",
        "Income": "Receitas", "Expenses": "Despesas", "Job schedule": "Agenda de serviços", "Clients": "Clientes",
        "Paid on": "Pago em", "Client": "Cliente", "Job": "Serviço", "Store": "Loja", "Category": "Categoria",
        "For client": "Para o cliente", "Time": "Hora", "Where": "Onde", "Status": "Status", "Pay by": "Pagar até",
        "Scheduled": "Agendado", "Waiting for payment": "Aguardando pagamento", "Late": "Atrasado", "Paid": "Pago",
        "No charge": "Sem cobrança", "Name": "Nome", "Phone": "Telefone", "Email": "E-mail", "Address": "Endereço",
        "Other addresses": "Outros endereços", "Language": "Idioma", "Notes": "Notas", "Total": "Total",
        "No clients yet.": "Ainda não há clientes.",
    },
}


def words(lang: str):
    """words("ru")("Income") -> "Доходы"; then the Money report's words (the periods, the expense types); else English."""
    own, money = WORDS.get(lang, {}), REPORT_I18N.get(lang, {})
    return lambda s: own.get(s) or money.get(s) or s


def parse_parts(text: str) -> list[str]:
    """"clients,income" -> ["income", "clients"] (the report's order). ValueError for none or an unknown one."""
    keys = {k.strip() for k in (text or "").split(",") if k.strip()}
    if not keys or keys - set(PARTS):
        raise ValueError("unknown part")
    return [k for k in PARTS if k in keys]


def file_name(start: str, end: str, fmt: str) -> str:
    return f"report-{start}-to-{end}.{fmt}"


def _money(v) -> float:
    return round(float(v or 0), 2)


def _day(v) -> str:
    return str(v or "")[:10]


def _status(r: dict, L) -> str:
    """The task's status as the app names it; a debt past its pay-by day is "Late" (red in the PDF)."""
    status = r.get("money_status") or "none"
    if status == "paid":
        return L("Paid") if _money(r.get("amount")) > 0 else L("No charge")
    if status == "waiting":
        return L("Late") if r.get("late") else L("Waiting for payment")
    return L("Scheduled")


def _total(rows: list, col: int) -> float:
    return round(sum(r[col] or 0 for r in rows), 2)


# a column: (its word, its width in the PDF in inches, its kind: date / text / long / money); a row of each part
# fits the landscape page (10 in between the margins)
INCOME = [("Paid on", 0.9, "date"), ("Client", 2.2, "text"), ("Job", 5.7, "long"), ("Amount", 1.2, "money")]
EXPENSES = [("Date", 0.9, "date"), ("Store", 1.8, "text"), ("Category", 1.5, "text"), ("What", 3.1, "long"),
            ("For client", 1.5, "text"), ("Amount", 1.2, "money")]
JOBS = [("Date", 0.8, "date"), ("Time", 0.65, "date"), ("Client", 1.3, "text"), ("Where", 1.65, "long"),
        ("Job", 2.2, "long"), ("Amount", 0.8, "money"), ("Status", 1.0, "text"), ("Pay by", 0.8, "date"),
        ("Paid on", 0.8, "date")]
CLIENTS = [("Name", 1.5, "text"), ("Phone", 1.1, "text"), ("Email", 1.8, "text"), ("Address", 2.2, "long"),
           ("Other addresses", 1.6, "long"), ("Language", 0.6, "text"), ("Notes", 1.2, "long")]


def sections(parts: list[str], data: dict, L) -> list[dict]:
    """data: clients, paid (the jobs paid in the period), expenses, jobs (the tasks of the period); the jobs come
    with client_name / site_client_name / late (main._shown). -> [{key, title, columns, rows, total, empty}]"""
    names = {c["id"]: c.get("name") or "" for c in data.get("clients", [])}
    out = []
    if "income" in parts:
        paid = sorted(data.get("paid", []), key=lambda r: (_day(r.get("paid_at")), _day(r.get("entry_date"))))
        rows = [[_day(r.get("paid_at")), r.get("client_name") or "", r.get("description") or "", _money(r.get("amount"))]
                for r in paid if _money(r.get("amount")) > 0]
        out.append({"key": "income", "title": L("Income"), "columns": INCOME, "rows": rows, "total": _total(rows, 3)})
    if "expenses" in parts:
        spent = sorted(data.get("expenses", []), key=lambda x: _day(x.get("date")))
        rows = [[_day(x.get("date")), x.get("store") or "", L(x.get("category") or ""), x.get("description") or "",
                 names.get(x.get("client_id"), ""), _money(x.get("amount"))] for x in spent]
        out.append({"key": "expenses", "title": L("Expenses"), "columns": EXPENSES, "rows": rows, "total": _total(rows, 5)})
    if "jobs" in parts:
        jobs = sorted(data.get("jobs", []), key=lambda r: (_day(r.get("entry_date")), r.get("entry_time") or ""))
        rows = [[_day(r.get("entry_date")), r.get("entry_time") or "", r.get("client_name") or "",
                 ", ".join(p for p in (r.get("site_client_name") or "", r.get("address") or "") if p),
                 r.get("description") or "", _money(r.get("amount")) or None, _status(r, L),
                 _day(r.get("due_date")), _day(r.get("paid_at"))] for r in jobs]
        out.append({"key": "jobs", "title": L("Job schedule"), "columns": JOBS, "rows": rows, "total": None})
    if "clients" in parts:
        cards = sorted(data.get("clients", []), key=lambda c: (c.get("name") or "").lower())
        rows = []
        for c in cards:
            others = [a for a in (c.get("addresses") or []) if (a.get("address") or "").strip()]
            rows.append([c.get("name") or "", c.get("phone") or "", c.get("email") or "", c.get("address") or "",
                         "; ".join(f"{a['label']}: {a['address']}" if (a.get("label") or "").strip() else a["address"]
                                   for a in others),
                         LANGUAGES.get(c.get("preferred_language") or "", ("", "", True))[1], c.get("notes") or ""])
        out.append({"key": "clients", "title": L("Clients"), "columns": CLIENTS, "rows": rows, "total": None,
                    "empty": L("No clients yet.")})
    return out


def summary(secs: list[dict], L) -> list[tuple[str, float]]:
    """The Money screen's numbers: Received, Spent, and Earned = the difference (when both are in)."""
    got = {s["key"]: s["total"] for s in secs if s["key"] in ("income", "expenses")}
    lines = []
    if "income" in got:
        lines.append((L("Received"), got["income"]))
    if "expenses" in got:
        lines.append((L("Spent"), got["expenses"]))
    if len(got) == 2:
        lines.append((L("Earned"), round(got["income"] - got["expenses"], 2)))
    return lines


def build(parts: list[str], data: dict, fmt: str, start: str, end: str, business: str, lang: str) -> bytes:
    L = words(lang)
    secs = sections(parts, data, L)
    title = f"{business} — {L('Report')}" if business else L("Report")
    period = L("{start} to {end}").format(start=start, end=end)
    sums = summary(secs, L)
    if fmt == "csv":
        return _csv(title, period, sums, secs, L)
    if fmt == "xlsx":
        return _xlsx(title, period, sums, secs, L)
    return _pdf(title, period, sums, secs, L)


def _plain(v, kind: str) -> str:
    if kind == "money":
        return "" if v is None else f"{v:.2f}"
    return str(v or "")


def _csv(title, period, sums, secs, L) -> bytes:
    out = StringIO()
    w = csv.writer(out)
    w.writerow([title])
    w.writerow([L("Period"), period])
    if sums:
        w.writerow([])
        for label, v in sums:
            w.writerow([label, f"{v:.2f}"])
    for s in secs:
        w.writerow([])
        w.writerow([s["title"]])
        w.writerow([L(c[0]) for c in s["columns"]])
        for row in s["rows"]:
            w.writerow([_plain(v, c[2]) for v, c in zip(row, s["columns"])])
        if s["total"] is not None:
            w.writerow([L("Total")] + [""] * (len(s["columns"]) - 2) + [f"{s['total']:.2f}"])
    return ("﻿" + out.getvalue()).encode("utf-8")   # the BOM lets Excel open Cyrillic names correctly


def _sheet_name(name: str) -> str:
    return "".join(ch for ch in name if ch not in "[]:*?/\\")[:31] or "Sheet"


def _xlsx(title, period, sums, secs, L) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    sheets = iter([wb.active])
    usd = "$#,##0.00"
    if sums:   # the first sheet: what the report is, and the Money screen's numbers
        ws = next(sheets)
        ws.title = _sheet_name(L("Summary"))
        ws.append([title])
        ws["A1"].font = Font(bold=True, size=14)
        ws.append([L("Period"), period])
        ws.append([])
        for label, v in sums:
            ws.append([label, v])
            ws.cell(ws.max_row, 2).number_format = usd
        ws.cell(ws.max_row, 1).font = ws.cell(ws.max_row, 2).font = Font(bold=True)
        ws.column_dimensions["A"].width = 26
        ws.column_dimensions["B"].width = 16
    for s in secs:   # a sheet each: the names on top, ready to sort and filter
        ws = next(sheets, None) or wb.create_sheet()
        ws.title = _sheet_name(s["title"])
        cols = s["columns"]
        ws.append([L(c[0]) for c in cols])
        for cell in ws[1]:
            cell.font = Font(bold=True)
            cell.fill = PatternFill("solid", fgColor="EEEEEE")
        for row in s["rows"]:
            ws.append([None if v in ("", None) else v for v in row])
        if s["total"] is not None and s["rows"]:
            ws.append([L("Total")] + [None] * (len(cols) - 2) + [s["total"]])
            for cell in ws[ws.max_row]:
                cell.font = Font(bold=True)
        for i, c in enumerate(cols, start=1):
            ws.column_dimensions[get_column_letter(i)].width = max(10, round(c[1] * 12))
            if c[2] == "money":
                for r in range(2, ws.max_row + 1):
                    ws.cell(r, i).number_format = usd
        ws.freeze_panes = "A2"
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _usd(v) -> str:
    if v in ("", None):
        return ""
    return f"-${abs(v):,.2f}" if v < 0 else f"${v:,.2f}"


def _pdf(title, period, sums, secs, L) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import landscape, letter
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    from invoice_pdf import fonts

    regular, bold = fonts()
    cell = ParagraphStyle("c", fontName=regular, fontSize=8, leading=10)
    head = ParagraphStyle("h", fontName=bold, fontSize=8, leading=10)
    head_right = ParagraphStyle("hr", parent=head, alignment=2)
    red = colors.HexColor("#DC2626")
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(letter), leftMargin=0.5 * inch, rightMargin=0.5 * inch,
                            topMargin=0.5 * inch, bottomMargin=0.5 * inch, title=title)
    story = [Paragraph(escape(title), ParagraphStyle("t", fontName=bold, fontSize=16, leading=20)),
             Paragraph(escape(f"{L('Period')}: {period}"), ParagraphStyle("p", fontName=regular, fontSize=10, leading=14)),
             Spacer(1, 8)]
    if sums:
        box = Table([[label, _usd(v)] for label, v in sums], colWidths=[2.4 * inch, 1.3 * inch], hAlign="LEFT")
        look = [("FONT", (0, 0), (-1, -1), regular, 10), ("ALIGN", (1, 0), (1, -1), "RIGHT")]
        if len(sums) == 3:   # Earned, under a line
            look += [("FONT", (0, 2), (-1, 2), bold, 10), ("LINEABOVE", (0, 2), (-1, 2), 0.5, colors.grey)]
        box.setStyle(TableStyle(look))
        story += [box, Spacer(1, 6)]
    for s in secs:
        story.append(Paragraph(escape(s["title"]), ParagraphStyle("s", fontName=bold, fontSize=13, leading=17,
                                                                  spaceBefore=10, spaceAfter=4)))
        if not s["rows"]:
            story.append(Paragraph(escape(s.get("empty") or L("Nothing in this period.")), cell))
            continue
        cols = s["columns"]
        data = [[Paragraph(escape(L(c[0])), head_right if c[2] == "money" else head) for c in cols]]
        look = [("FONT", (0, 1), (-1, -1), regular, 8), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F2F2F2")),
                ("LINEBELOW", (0, 1), (-1, -1), 0.25, colors.HexColor("#DDDDDD"))]
        look += [("ALIGN", (i, 0), (i, -1), "RIGHT") for i, c in enumerate(cols) if c[2] == "money"]
        late = L("Late")
        for row in s["rows"]:
            i = len(data)
            data.append([_usd(v) if c[2] == "money" else Paragraph(escape(str(v or "")), cell) if c[2] in ("text", "long")
                         else str(v or "") for v, c in zip(row, cols)])
            if s["key"] == "jobs" and row[6] == late:   # a debt past its day: red, as in the app
                data[i][6] = Paragraph(escape(late), ParagraphStyle("late", parent=cell, textColor=red))
        if s["total"] is not None:
            n = len(data)
            data.append([Paragraph(escape(L("Total")), head)] + [""] * (len(cols) - 2) + [_usd(s["total"])])
            look += [("FONT", (0, n), (-1, n), bold, 9), ("LINEABOVE", (0, n), (-1, n), 0.75, colors.black)]
        table = Table(data, colWidths=[c[1] * inch for c in cols], repeatRows=1)
        table.setStyle(TableStyle(look))
        story.append(table)
    doc.build(story)
    return buf.getvalue()
