import io
from unittest.mock import patch

import httpx
from PIL import Image

from app.config import settings
from app.schemas import Patient, MedicineInput
from app.services.document_ocr import pages, read_page, cloud_lines
from app.services.prescription import parse_lines, recognize
from app.services.safety import safety_check


def photo():
    output = io.BytesIO()
    Image.new("RGB", (100, 100), "white").save(output, format="PNG")
    return output.getvalue()


def test_name_only_is_allowed_and_never_verified(client):
    medicine = {"name": "Unknown Brand", "confirmed": True}
    result = client.post("/api/v1/comparisons", json={"prescribed": medicine, "alternative": medicine})
    assert result.status_code == 200
    assert result.json()["status"] == "UNABLE_TO_VERIFY"


def test_resolver_returns_candidates_not_confirmations(client):
    result = client.post("/api/v1/medicines/resolve", json={"name": "Demo Para"}).json()
    assert result["status"] == "ambiguous"
    assert all(not p["confirmed"] for p in result["candidates"])
    assert client.post("/api/v1/medicines/resolve", json={"name": "UnknownBrand"}).json()["status"] == "unknown"


def test_multiple_medicines_and_literal_directions(db):
    parsed = parse_lines(
        [
            ("Dr. Example", 0.99),
            ("Patient: Example", 0.99),
            ("Tab ibuprofen 400 mg 1-0-1 5 days after food", 0.94),
            ("Cap UnknownDrug 20 mg OD 7 days", 0.83),
        ],
        2,
        db,
    )
    assert len(parsed) == 2
    assert parsed[0].name.value == "ibuprofen"
    assert parsed[0].page == 2
    assert parsed[0].frequency.value == "1-0-1"
    assert parsed[0].duration.value == "5 days"
    assert parsed[0].food.value == "after food"
    assert parsed[0].dose is None
    assert all(not p.confirmed for p in parsed)


def test_low_confidence_never_resolves_or_confirms(db):
    readings = parse_lines([("Tab Demo Para A 500 mg", 0.21)], 1, db)
    assert len(readings) == 1
    assert readings[0].candidates == []
    assert not readings[0].confirmed


def test_multi_page_route_and_no_persistence(client):
    with patch(
        "app.services.prescription.read_page", return_value=([("Tab Example 20 mg BD", 0.9)], "local", ["printed_only"])
    ):
        response = client.post(
            "/api/v1/documents/recognize",
            files=[("files", ("one.png", photo(), "image/png")), ("files", ("two.png", photo(), "image/png"))],
        )
    assert response.status_code == 200
    result = response.json()
    assert result["pages"] == 2
    assert [m["page"] for m in result["medicines"]] == [1, 2]
    assert not result["handwriting_supported"]
    assert "printed_only" in result["warnings"]
    assert response.headers["cache-control"] == "no-store"


def test_blank_and_ambiguous_document(db):
    with patch("app.services.prescription.read_page", return_value=([], "local", ["printed_only"])):
        result = recognize([Image.new("RGB", (100, 100))], False, db)
    assert result.status == "manual_required"
    assert result.kind == "uncertain"
    assert result.medicines == []
    assert "unclear_reading" in result.warnings


def test_cloud_never_called_without_consent(monkeypatch):
    monkeypatch.setattr(settings(), "ocr_provider", "google_vision")
    monkeypatch.setattr(settings(), "google_vision_api_key", "test-only")
    with (
        patch("app.services.document_ocr.cloud_lines") as cloud,
        patch("app.services.document_ocr.local_lines", return_value=[]),
    ):
        _, provider, notices = read_page(Image.new("RGB", (10, 10)), False)
    cloud.assert_not_called()
    assert provider == "local"
    assert "printed_only" in notices


def test_cloud_outage_reports_local_fallback(monkeypatch):
    monkeypatch.setattr(settings(), "ocr_provider", "google_vision")
    monkeypatch.setattr(settings(), "google_vision_api_key", "test-only")
    with (
        patch("app.services.document_ocr.cloud_lines", side_effect=httpx.ConnectError("offline")),
        patch("app.services.document_ocr.local_lines", return_value=[]),
    ):
        _, provider, notices = read_page(Image.new("RGB", (10, 10)), True)
    assert provider == "local"
    assert set(notices) == {"provider_unavailable", "printed_only"}


def test_cloud_contract_uses_fixed_endpoint_and_preserves_lines(monkeypatch):
    monkeypatch.setattr(settings(), "google_vision_api_key", "test-only")
    annotation = {
        "responses": [
            {
                "fullTextAnnotation": {
                    "pages": [
                        {
                            "blocks": [
                                {
                                    "paragraphs": [
                                        {
                                            "words": [
                                                {
                                                    "confidence": 0.8,
                                                    "symbols": [
                                                        {"text": "A"},
                                                        {
                                                            "text": "B",
                                                            "property": {"detectedBreak": {"type": "LINE_BREAK"}},
                                                        },
                                                    ],
                                                }
                                            ]
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                }
            }
        ]
    }
    with patch("app.services.document_ocr.httpx.Client") as client:
        reply = client.return_value.__enter__.return_value.post.return_value
        reply.json.return_value = annotation
        assert cloud_lines(Image.new("RGB", (10, 10))) == [("AB", 0.8)]
        call = client.return_value.__enter__.return_value.post.call_args
        assert call.args[0] == "https://vision.googleapis.com/v1/images:annotate"
        assert call.kwargs["headers"] == {"X-Goog-Api-Key": "test-only"}
        assert call.kwargs["json"]["requests"][0]["features"][0]["type"] == "DOCUMENT_TEXT_DETECTION"


def test_upload_rejects_bad_types_signature_and_page_count(client):
    assert (
        client.post("/api/v1/documents/recognize", files={"files": ("x.svg", b"<svg/>", "image/svg+xml")}).status_code
        == 415
    )
    assert (
        client.post("/api/v1/documents/recognize", files={"files": ("x.png", b"notpng", "image/png")}).status_code
        == 422
    )
    assert (
        client.post("/api/v1/documents/recognize", files={"files": ("x.pdf", b"notpdf", "application/pdf")}).status_code
        == 422
    )
    assert (
        client.post("/api/v1/documents/recognize", files=[("files", ("x.png", photo(), "image/png"))] * 5).status_code
        == 422
    )


def test_pdf_renders_pages_and_cleans_files():
    output = io.BytesIO()
    Image.new("RGB", (200, 300), "white").save(
        output, format="PDF", save_all=True, append_images=[Image.new("RGB", (200, 300), "white")]
    )
    result = pages(output.getvalue(), "application/pdf")
    assert len(result) == 2
    assert all(max(page.size) <= 2400 for page in result)


def test_skipped_is_distinct_from_explicit_no(db):
    med = MedicineInput(name="Unknown")
    unknown = safety_check([med], Patient(), db)
    no = safety_check([med], Patient(allergies_answer="no", conditions_answer="no", current_medicines_answer="no"), db)
    assert any("Allergies / prior reactions not supplied" in s for s in unknown.unresolved)
    assert not any("Allergies / prior reactions not supplied" in s for s in no.unresolved)
    assert no.status == "INCOMPLETE"


def test_unknown_current_brands_are_explicitly_unassessed(db, med):
    result = safety_check([med], Patient(current_medicines=["UnknownBrand", "Demo Ibu 400", "warfarin 5 mg"]), db)
    assert result.unassessed_medicines == ["UnknownBrand", "Demo Ibu 400"]
    assert any(f.message_key == "ibu-warfarin" for f in result.findings)


def test_current_brand_resolution_requires_real_fresh_source(db):
    from app.models import Product
    from app.services.identity import current_ingredients
    from app.services.safety import medication_name

    product = db.get(Product, "demo-ibu")
    product.synthetic = False
    assert current_ingredients([product.name], db, medication_name) == (set(), [product.name])
    product.source_id = "ibuprofen-label"
    db.flush()
    assert current_ingredients([product.name], db, medication_name) == ({"ibuprofen"}, [])
