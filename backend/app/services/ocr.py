import io
import re
import warnings
from PIL import Image, ImageOps, UnidentifiedImageError
import pytesseract
from pydantic import ValidationError
from fastapi import HTTPException
from ..config import settings
from ..schemas import Identification, MedicineInput, Component
from ..catalog import search
from .normalize import normalize

MAX_BYTES = 5 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 12_000_000


def identify(data: bytes, mime: str, db) -> Identification:
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image must be at most 5 MB.")
    if mime not in {"image/png", "image/jpeg", "image/webp"}:
        raise HTTPException(415, "Upload a PNG, JPEG or WebP image.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            img = Image.open(io.BytesIO(data))
            if img.format not in {"PNG", "JPEG", "WEBP"} or Image.MIME[img.format] != mime:
                raise ValueError("File signature mismatch")
            img.verify()
            img = Image.open(io.BytesIO(data))
            if getattr(img, "n_frames", 1) != 1:
                raise ValueError("Animated images are unsupported")
            img = ImageOps.autocontrast(ImageOps.grayscale(ImageOps.exif_transpose(img)))
            img.thumbnail((2400, 2400))
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise HTTPException(422, "Image is invalid, too large in dimensions, or unsupported.") from None
    if settings().tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = settings().tesseract_cmd
    try:
        result = pytesseract.image_to_data(img, output_type=pytesseract.Output.DICT, timeout=12, config="--psm 6")
    except (pytesseract.TesseractNotFoundError, pytesseract.TesseractError, RuntimeError):
        return Identification(
            status="manual_required",
            text="",
            confidence=0,
            candidates=[],
            message="Text extraction is unavailable or timed out. Enter and verify the label details manually.",
        )
    words = [
        (text, float(conf)) for text, conf in zip(result["text"], result["conf"]) if text.strip() and float(conf) >= 0
    ]
    text = " ".join(w[0] for w in words)[:8000]
    confidence = sum(w[1] for w in words) / (len(words) * 100) if words else 0
    candidates = []
    # Bounded searches; suggestions never become a confirmed identity.
    for token in list(dict.fromkeys(re.findall(r"[A-Za-z][A-Za-z-]{3,}", text)))[:20]:
        found, _ = search(db, token, page_size=5)
        candidates.extend(found)
    candidates = list({c.product_id: c for c in candidates}.values())[:8]
    extracted = None
    parsed = re.findall(r"([A-Za-z][A-Za-z -]{2,50}?)\s+(\d+(?:\.\d+)?)\s*(mcg|mg|g)\b", text, flags=re.I)
    if parsed and confidence >= 0.55:
        try:
            components = [Component(name=n.strip(), strength=s, unit=u.lower()) for n, s, u in parsed[:8]]
            if len({normalize(c.name) for c in components}) == len(components):
                extracted = MedicineInput(
                    name="Review extracted label",
                    ingredients=components,
                    form="tablet" if re.search(r"\btablets?\b", text, re.I) else None,
                )
        except ValidationError:
            # OCR can misread decimals or merge lines. Preserve raw text for review,
            # but never coerce invalid measurements into a usable medicine draft.
            extracted = None
    good = bool(text) and confidence >= 0.55
    return Identification(
        status="review_required" if good else "manual_required",
        text=text,
        confidence=round(confidence, 3),
        candidates=candidates if good else [],
        extracted=extracted if good else None,
        message="OCR is a draft, not identification. Confirm every ingredient, salt, strength, form, route and release type against the packaging."
        if good
        else "The image could not be read reliably. Try a clear packaging photo or enter the details manually. Handwriting may not be recognized.",
    )
