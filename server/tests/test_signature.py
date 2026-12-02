"""The owner's signature (2026-12-02): drawn in the app, saved in Settings, printed on invoices and estimates."""
import base64
from io import BytesIO

from PIL import Image as PILImage
from pypdf import PdfReader

from invoice_pdf import build_pdf
from tests.test_api import api, fake  # noqa: F401  (pytest fixtures)
from tests.test_pdf import ITEM


def png_data_url(w=300, h=100) -> str:
    buf = BytesIO()
    PILImage.new("RGBA", (w, h), (0, 0, 0, 0)).save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def text(pdf: bytes) -> str:
    return "\n".join(p.extract_text() for p in PdfReader(BytesIO(pdf)).pages)


def test_the_signature_is_printed_with_the_name_in_the_document_language():
    biz = {"name": "Fix-It Pro", "signature": png_data_url()}
    assert "SIGNATURE · Fix-It Pro" in text(build_pdf(ITEM, {}, biz, "en"))
    assert "ПОДПИСЬ · Fix-It Pro" in text(build_pdf({**ITEM, "kind": "estimate", "number": "EST-0001"}, {}, biz, "ru"))
    assert "SIGNATURE" not in text(build_pdf(ITEM, {}, {"name": "Fix-It Pro"}, "en"))   # none drawn: no line
    assert "SIGNATURE" not in text(build_pdf(ITEM, {}, {"signature": "data:image/png;base64,broken"}, "en"))


def test_settings_keep_a_picture_only_and_it_can_be_removed(api):
    pic = png_data_url()
    assert api.patch("/api/settings", json={"signature": pic}).json()["signature"] == pic
    assert api.patch("/api/settings", json={"signature": "<script>"}).status_code == 422
    assert api.patch("/api/settings", json={"signature": ""}).json()["signature"] == ""
