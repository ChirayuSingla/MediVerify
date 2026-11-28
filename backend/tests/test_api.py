import asyncio
import io
from PIL import Image
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
import pytest
import pytesseract
import httpx
from app.models import Product, ProductIngredient
from app.seed import seed
from app.services import ocr
from app.services.providers import CachedTransport, RxNormProvider
from app.config import settings


def image_bytes():
    data = io.BytesIO()
    Image.new("RGB", (100, 100), "white").save(data, format="PNG")
    return data.getvalue()


def test_health_and_missing_migration_readiness(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/ready").status_code == 503


def test_search_pagination_and_details(client):
    response = client.get("/api/v1/medicines/search?q=para&page_size=2")
    assert response.status_code == 200
    assert len(response.json()["items"]) == 2
    assert response.json()["total"] == 5
    assert client.get("/api/v1/medicines/demo-ibu").json()["synthetic"]
    assert client.get("/api/v1/medicines/nonexistent").status_code == 404
    assert client.get("/api/v1/medicines/search?page_size=1000").status_code == 422
    assert client.get("/api/v1/medicines/search?q=%25").json()["total"] == 0


def test_confirm_required_and_no_persistence(client, med):
    payload = {"prescribed": med.model_dump(mode="json"), "alternative": med.model_dump(mode="json")}
    report = client.post("/api/v1/comparisons", json=payload)
    assert report.status_code == 200
    assert report.headers["cache-control"] == "no-store"
    assert client.get("/api/v1/comparisons/" + report.json()["id"]).status_code == 410
    payload["prescribed"]["confirmed"] = False
    assert client.post("/api/v1/comparisons", json=payload).status_code == 422


def test_invalid_input_does_not_echo_health_data(client, med):
    result = client.post(
        "/api/v1/comparisons",
        json={
            "prescribed": med.model_dump(mode="json"),
            "alternative": med.model_dump(mode="json"),
            "patient": {"age": "private-health-string"},
        },
    )
    assert result.status_code == 422
    assert "private-health-string" not in result.text


@pytest.mark.parametrize(
    "mime,data,expected",
    [
        ("image/svg+xml", b"<svg/>", 415),
        ("image/png", b"bad image", 422),
        ("image/jpeg", image_bytes(), 422),
        ("image/png", b"x" * (5 * 1024 * 1024 + 1), 413),
    ],
    ids=["svg", "corrupt", "mime-mismatch", "oversized"],
)
def test_upload_security(client, mime, data, expected):
    assert (
        client.post("/api/v1/medicines/identify", files={"file": ("../../evil.png", data, mime)}).status_code
        == expected
    )


def test_oversized_json(client):
    assert client.post("/api/v1/comparisons", content=b"x" * (130 * 1024)).status_code == 413


def test_ocr_unavailable_returns_manual(client, monkeypatch):
    def fail(*args, **kwargs):
        raise pytesseract.TesseractNotFoundError()

    monkeypatch.setattr(ocr.pytesseract, "image_to_data", fail)
    result = client.post("/api/v1/medicines/identify", files={"file": ("label.png", image_bytes(), "image/png")})
    assert result.status_code == 200
    assert result.json()["status"] == "manual_required"


def test_ocr_ambiguous_candidates_require_confirmation(client, monkeypatch):
    monkeypatch.setattr(
        ocr.pytesseract,
        "image_to_data",
        lambda *a, **k: {"text": ["paracetamol", "500", "mg", "tablets"], "conf": [90, 90, 90, 90]},
    )
    result = client.post("/api/v1/medicines/identify", files={"file": ("label.png", image_bytes(), "image/png")}).json()
    assert result["status"] == "review_required"
    assert len(result["candidates"]) > 1
    assert all(not c["confirmed"] for c in result["candidates"])
    assert result["extracted"]["route"] is None
    assert result["extracted"]["release"] is None


def test_low_confidence_not_guessed(client, monkeypatch):
    monkeypatch.setattr(ocr.pytesseract, "image_to_data", lambda *a, **k: {"text": ["ibuprofen"], "conf": [15]})
    result = client.post("/api/v1/medicines/identify", files={"file": ("label.png", image_bytes(), "image/png")}).json()
    assert result["status"] == "manual_required"
    assert result["candidates"] == []


def test_ocr_invalid_measurement_is_not_a_server_error(client, monkeypatch):
    monkeypatch.setattr(
        ocr.pytesseract,
        "image_to_data",
        lambda *a, **k: {"text": ["ibuprofen", "999999999999999999", "mg"], "conf": [90, 90, 90]},
    )
    response = client.post("/api/v1/medicines/identify", files={"file": ("label.png", image_bytes(), "image/png")})
    assert response.status_code == 200
    assert response.json()["extracted"] is None


def test_seed_idempotence_and_foreign_keys(db):
    seed(db)
    seed(db)
    assert db.scalar(select(func.count()).select_from(Product)) == 6
    db.add(ProductIngredient(product_id="missing", ingredient_id=999, salt="base", strength=1, unit="mg"))
    with pytest.raises(IntegrityError):
        db.flush()
    db.rollback()


def test_rate_limit(client, monkeypatch):
    monkeypatch.setattr(settings(), "rate_limit_per_minute", 1)
    assert client.get("/api/v1/sources").status_code == 200
    assert client.get("/api/v1/sources").status_code == 429
    assert client.get("/health").status_code == 200


def test_provider_disabled_and_outage(monkeypatch):
    monkeypatch.setattr(settings(), "external_apis_enabled", False)
    assert not asyncio.run(RxNormProvider().lookup("ibuprofen")).available

    async def fail(*a, **k):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(httpx.AsyncClient, "get", fail)
    assert (
        asyncio.run(CachedTransport().get("https://rxnav.nlm.nih.gov/REST/drugs.json", {"name": "ibuprofen"})) is None
    )


def test_provider_cache(monkeypatch):
    calls = []

    async def respond(*a, **k):
        calls.append(1)
        return httpx.Response(200, json={"drugGroup": {}}, request=httpx.Request("GET", "https://rxnav.nlm.nih.gov"))

    monkeypatch.setattr(httpx.AsyncClient, "get", respond)
    transport = CachedTransport()

    async def run():
        await transport.get("https://rxnav.nlm.nih.gov/REST/drugs.json", {"name": "x"})
        await transport.get("https://rxnav.nlm.nih.gov/REST/drugs.json", {"name": "x"})

    asyncio.run(run())
    assert len(calls) == 1
