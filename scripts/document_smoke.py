"""Real printed OCR and PDF smoke test; no handwriting accuracy claims or patient data."""

import io
import httpx
from PIL import Image, ImageDraw, ImageFont


def page(lines):
    image = Image.new("RGB", (1800, 900), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 48)
    for index, line in enumerate(lines):
        draw.text((70, 70 + index * 110), line, font=font, fill="black")
    return image


first = page(
    [
        "Rx - SYNTHETIC TEST ONLY",
        "Tab ibuprofen 400 mg BD 5 days after food",
        "Tab paracetamol 500 mg OD 3 days",
    ]
)
second = page(["Rx - SYNTHETIC TEST ONLY", "Tab UnknownDrug 20 mg OD 7 days"])
with httpx.Client(base_url="http://127.0.0.1:8000", timeout=150) as client:
    for extension, mime in [("png", "image/png"), ("pdf", "application/pdf")]:
        files = []
        if extension == "pdf":
            output = io.BytesIO()
            first.save(output, "PDF", save_all=True, append_images=[second])
            files.append(("files", ("synthetic.pdf", output.getvalue(), mime)))
        else:
            for image in [first, second]:
                output = io.BytesIO()
                image.save(output, "PNG")
                files.append(("files", ("synthetic.png", output.getvalue(), mime)))
        response = client.post("/api/v1/documents/recognize", files=files)
        response.raise_for_status()
        result = response.json()
        assert result["pages"] == 2, result
        assert result["kind"] == "prescription", result
        assert len(result["medicines"]) == 3, result
        assert all(not m["confirmed"] for m in result["medicines"])
        assert "printed_only" in result["warnings"]
        assert not result["handwriting_supported"]
        print(
            f"Actual {extension.upper()} -> Tesseract -> prescription parsing: 2 pages, 3 unconfirmed medicine readings."
        )
    output = io.BytesIO()
    Image.new("RGB", (300, 300), "white").save(output, "PNG")
    result = client.post(
        "/api/v1/documents/recognize",
        files={"files": ("blank.png", output.getvalue(), "image/png")},
    ).json()
    assert result["status"] == "manual_required"
    print("Blank image: manual review required; no medicine invented.")
