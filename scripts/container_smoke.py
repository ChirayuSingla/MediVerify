"""Run inside the backend container: actual OCR, API, PostgreSQL and provider smoke checks.

Contains only a programmatically drawn synthetic label and synthetic patient entries.
"""

import io
import json
from pathlib import Path
import httpx
from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import text
from app.db import SessionLocal


def main():
    base = "http://127.0.0.1:8000"
    with httpx.Client(base_url=base, timeout=30) as client:
        assert client.get("/health").json()["status"] == "ok"
        assert client.get("/ready").json()["status"] == "ready"
        image = Image.new("RGB", (1600, 500), "white")
        draw = ImageDraw.Draw(image)
        font = ImageFont.load_default(size=60)
        draw.text(
            (50, 60), "SYNTHETIC LABEL FOR SOFTWARE TEST", font=font, fill="black"
        )
        draw.text((50, 180), "ibuprofen 400 mg tablets", font=font, fill="black")
        buffer = io.BytesIO()
        image.save(buffer, "PNG")
        response = client.post(
            "/api/v1/medicines/identify",
            files={"file": ("synthetic.png", buffer.getvalue(), "image/png")},
        )
        response.raise_for_status()
        result = response.json()
        assert result["status"] == "review_required", result["message"]
        assert "ibuprofen" in result["text"].lower(), result["text"]
        assert result["extracted"] and result["extracted"]["confirmed"] is False
        print("Actual Tesseract OCR: passed; draft requires confirmation.")
        a = client.get("/api/v1/medicines/demo-para-500-a").json()
        b = client.get("/api/v1/medicines/demo-para-650").json()
        fields = {"product_id", "name", "ingredients", "form", "route", "release"}
        payload = {
            key: {
                **{k: v for k, v in product.items() if k in fields},
                "confirmed": True,
            }
            for key, product in [("prescribed", a), ("alternative", b)]
        }
        report = client.post("/api/v1/comparisons", json=payload)
        report.raise_for_status()
        assert report.json()["status"] == "IMPORTANT_DIFFERENCE_FOUND"
        assert report.json()["safety"]["findings"] == []
        assert (
            client.get("/api/v1/comparisons/" + report.json()["id"]).status_code == 410
        )
        print("Actual comparison API and no-persistence policy: passed.")
        output = Path("/tmp/openapi.json")
        output.write_text(json.dumps(client.get("/openapi.json").json(), indent=2))
    with SessionLocal() as db:
        assert (
            db.execute(text("SELECT version_num FROM alembic_version")).scalar()
            == "0001"
        )
        assert db.execute(text("SELECT count(*) FROM products")).scalar() == 6
    print("PostgreSQL migration and six explicit demo records: passed.")


if __name__ == "__main__":
    main()
