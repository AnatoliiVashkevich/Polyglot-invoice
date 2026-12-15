"""The PDF itself: labels in each language, Cyrillic, tax lines, file names."""
from io import BytesIO
from pathlib import Path

import pypdf

import invoice_pdf
from invoice_pdf import build_pdf, date_text, file_name

ITEM = {"kind": "invoice", "status": "created", "number": "INV-0012", "date": "2026-11-19", "due_date": "2026-12-04",
        "lines": [{"text": "Установка двери", "qty": 2, "price": 200, "kind": "work"},
                  {"text": "Materials", "qty": 1, "price": 64.5, "kind": "material"}],
        "subtotal": 464.5, "tax": 4.52, "tax_rate": 7, "total": 469.02, "terms": "1-year warranty on labor"}


def test_pdf_builds_in_every_language():
    for lang in ("en", "es", "pt", "ru", "uk"):
        pdf = build_pdf(ITEM, {"name": "Ann Lee", "address": "5 Oak St"}, {"name": "Fix-It Pro", "payment_info": "Zelle"}, lang)
        assert pdf.startswith(b"%PDF") and len(pdf) > 1500


def test_paid_and_estimate_versions():
    assert build_pdf({**ITEM, "status": "paid", "paid_date": "2026-11-20"}, {}, {}, "en").startswith(b"%PDF")
    assert build_pdf({**ITEM, "kind": "estimate", "number": "EST-0001"}, {}, {}, "es").startswith(b"%PDF")
    assert build_pdf({**ITEM, "lines": []}, {}, {}, "en").startswith(b"%PDF")


def test_file_names_and_dates():
    assert file_name(ITEM, "es") == "INV-0012-ES.pdf"
    assert file_name({"number": "2026/045"}, "en") == "2026-045-EN.pdf"
    assert date_text("2026-11-19", "en") == "11/19/2026"
    assert date_text("2026-11-19", "ru") == "19.11.2026"
    assert date_text("2026-11-19", "es") == "19/11/2026"


def test_the_total_is_never_split_over_two_lines(monkeypatch):
    """The owner, 2026-12-14, an estimate's PDF from the site: "$4,900.0" over "0" next to ESTIMATED TOTAL ("меня
    подводит то что Тотал 0"). The site's font (DejaVu, wider than Arial) is used here, as on Render."""
    fonts = Path(invoice_pdf.__file__).parent / "fonts"
    monkeypatch.setenv("PDF_FONT", str(fonts / "DejaVuSans.ttf"))
    monkeypatch.setenv("PDF_FONT_BOLD", str(fonts / "DejaVuSans-Bold.ttf"))
    monkeypatch.setattr(invoice_pdf, "_fonts", None)
    for total, shown in ((4900, "$4,900.00"), (12345.67, "$12,345.67"), (1_000_000, "$1,000,000.00"),
                         (987_654_321.98, "$987,654,321.98")):
        item = {"kind": "estimate", "number": "EST-0003", "date": "2026-12-14", "subtotal": total, "tax": 0, "total": total,
                "lines": [{"text": "Gate posts and two gate leaves", "qty": 1, "price": total, "kind": "work"}]}
        pdf = build_pdf(item, {"name": "Ann Lee"}, {"name": "Fix-It Pro", "payment_info": "Zelle"}, "en")
        text = pypdf.PdfReader(BytesIO(pdf)).pages[0].extract_text()
        after = text[text.index("ESTIMATED TOTAL"):]
        assert shown in after, after[:60]   # the whole sum, on one line
    assert invoice_pdf.one_line_size("$4,900.00", "Helvetica-Bold", 14, 1000) == 14   # room: as big as always
    assert invoice_pdf.one_line_size("$4,900.00", "Helvetica-Bold", 14, 40) == 9      # never smaller than 9
