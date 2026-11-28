"""Bounded local and opt-in cloud OCR. No storage, remote URLs, or clinical inference."""

import base64
import io
import re
import subprocess
import tempfile
import warnings
from pathlib import Path

import httpx
import pytesseract
from fastapi import HTTPException
from PIL import Image, ImageOps, UnidentifiedImageError
from ..config import settings
from .ocr import MAX_BYTES

MAX_PAGES = 4


def image_page(data: bytes, mime: str) -> Image.Image:
    if mime not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(415, "unsupported_file")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as original:
                if original.format not in {"PNG", "JPEG", "WEBP"} or Image.MIME[original.format] != mime:
                    raise ValueError()
                original.verify()
            with Image.open(io.BytesIO(data)) as original:
                if getattr(original, "n_frames", 1) != 1:
                    raise ValueError()
                page = ImageOps.exif_transpose(original).convert("RGB")
                page.thumbnail((2400, 2400))
                return page
    except (OSError, ValueError, UnidentifiedImageError, Image.DecompressionBombWarning, Image.DecompressionBombError):
        raise HTTPException(422, "invalid_image") from None


def pages(data: bytes, mime: str) -> list[Image.Image]:
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "file_too_large")
    if mime != "application/pdf":
        return [image_page(data, mime)]
    if not data.startswith(b"%PDF-"):
        raise HTTPException(422, "invalid_pdf")
    try:
        with tempfile.TemporaryDirectory(prefix="mediverify-") as directory:
            path = Path(directory) / "document.pdf"
            path.write_bytes(data)
            info = subprocess.run(["pdfinfo", str(path)], capture_output=True, timeout=8, check=True).stdout.decode()
            count = re.search(r"Pages:\s+(\d+)", info)
            if not count or int(count[1]) > MAX_PAGES or re.search(r"Encrypted:\s+yes", info):
                raise HTTPException(422, "pdf_page_limit_or_encrypted")
            subprocess.run(
                [
                    "pdftoppm",
                    "-f",
                    "1",
                    "-l",
                    str(MAX_PAGES),
                    "-scale-to",
                    "2400",
                    "-png",
                    str(path),
                    str(Path(directory) / "page"),
                ],
                capture_output=True,
                timeout=20,
                check=True,
            )
            return [image_page(p.read_bytes(), "image/png") for p in sorted(Path(directory).glob("page-*.png"))]
    except (OSError, subprocess.SubprocessError):
        raise HTTPException(422, "pdf_unavailable") from None


def local_lines(page: Image.Image) -> list[tuple[str, float]]:
    if settings().tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = settings().tesseract_cmd
    data = pytesseract.image_to_data(
        ImageOps.autocontrast(page.convert("L")), config="--psm 6", timeout=12, output_type=pytesseract.Output.DICT
    )
    grouped = {}
    for i, word in enumerate(data["text"]):
        confidence = float(data["conf"][i])
        if not word.strip() or confidence < 0:
            continue
        key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
        grouped.setdefault(key, []).append((word, confidence / 100))
    return [(" ".join(w for w, _ in words)[:500], min(c for _, c in words)) for words in grouped.values()][:100]


def cloud_lines(page: Image.Image) -> list[tuple[str, float]]:
    output = io.BytesIO()
    page.save(output, format="PNG")
    with httpx.Client(timeout=18, follow_redirects=False) as client:
        response = client.post(
            "https://vision.googleapis.com/v1/images:annotate",
            headers={"X-Goog-Api-Key": settings().google_vision_api_key},
            json={
                "requests": [
                    {
                        "image": {"content": base64.b64encode(output.getvalue()).decode()},
                        "features": [{"type": "DOCUMENT_TEXT_DETECTION"}],
                    }
                ]
            },
        )
        response.raise_for_status()
        result = response.json()["responses"][0]
        if "error" in result:
            raise ValueError("provider_error")
        lines = []
        for p in result.get("fullTextAnnotation", {}).get("pages", []):
            for block in p.get("blocks", []):
                for paragraph in block.get("paragraphs", []):
                    words, confidences = [], []
                    for word in paragraph.get("words", []):
                        symbols = word.get("symbols", [])
                        words.append("".join(s.get("text", "") for s in symbols))
                        confidences.append(max(0, min(1, float(word.get("confidence", 0)))))
                        end = symbols[-1].get("property", {}).get("detectedBreak", {}).get("type") if symbols else None
                        if end in {"EOL_SURE_SPACE", "LINE_BREAK"}:
                            lines.append((" ".join(words)[:500], min(confidences)))
                            words, confidences = [], []
                    if words:
                        lines.append((" ".join(words)[:500], min(confidences)))
        return lines[:100]


def read_page(page: Image.Image, consent: bool):
    warnings_out = []
    if consent and settings().ocr_provider == "google_vision" and settings().google_vision_api_key:
        try:
            return cloud_lines(page), "google_vision", warnings_out
        except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError):
            warnings_out.append("provider_unavailable")
    warnings_out.append("printed_only")
    try:
        return local_lines(page), "local", warnings_out
    except (pytesseract.TesseractNotFoundError, pytesseract.TesseractError, RuntimeError):
        return [], "local", [*warnings_out, "reader_unavailable"]
