"""Conservative transcription: retain literal instructions, never invent a regimen."""

import re
from ..catalog import search
from ..recognition_schemas import DocumentReading, MedicineReading, Reading
from .document_ocr import read_page

STRENGTH = r"\b\d+(?:\.\d+)?\s*(?:mcg|mg|g|ml|IU|%)\b"


def field(pattern, text, confidence):
    match = re.search(pattern, text, re.I)
    return Reading(value=match.group(0), confidence=confidence) if match else None


def parse_lines(lines, page, db):
    medicines = []
    for line, confidence in lines:
        if re.match(r"\s*(?:Dr[.\s]|doctor\b|patient\b|address\b|phone\b|date\b|age\b|hospital\b)", line, re.I):
            continue
        prefix = re.match(
            r"^\s*(?:\d+[.)]\s*)?(?:tab(?:let)?s?|cap(?:sule)?s?|syr(?:up)?|inj(?:ection)?)\.?\s+", line, re.I
        )
        measurement = re.search(STRENGTH, line, re.I)
        text = line[prefix.end() :] if prefix else line
        name = re.split(
            STRENGTH + r"|\b\d\s*[-–]\s*\d\s*[-–]\s*\d\b|\b(?:once|twice|daily|OD|BD|TDS)\b",
            text,
            maxsplit=1,
            flags=re.I,
        )[0].strip(" .:-")[:120]
        if not name or len(name) < 2:
            continue
        candidates, _ = search(db, name, page_size=6)
        # A complete catalogue name may occur on packaging without a strength.
        exact = [p for p in candidates if p.name.casefold() == name.casefold()]
        if not (prefix or measurement or exact):
            continue
        medicines.append(
            MedicineReading(
                page=page,
                name=Reading(value=name, confidence=confidence),
                original_line=line,
                strength=field(STRENGTH, line, confidence),
                frequency=field(
                    r"\b(?:\d\s*[-–]\s*\d\s*[-–]\s*\d|once daily|twice daily|OD|BD|TDS|QID|SOS)\b", line, confidence
                ),
                duration=field(r"\b\d+\s*(?:days?|weeks?|months?)\b", line, confidence),
                food=field(r"\b(?:before|after|with)\s+(?:food|meals?)\b", line, confidence),
                dose=field(r"\b\d+(?:/\d+)?\s*(?:tablets?|capsules?|teaspoons?)\b", line, confidence),
                candidates=candidates if confidence >= 0.65 else [],
            )
        )
    return medicines[:20]


def recognize(pages, consent, db):
    medicines, warnings, providers, text = [], ["review_readings", "instructions_as_written"], [], []
    for index, page in enumerate(pages, 1):
        lines, provider, notices = read_page(page, consent)
        medicines.extend(parse_lines(lines, index, db))
        warnings.extend(notices)
        providers.append(provider)
        text.extend(line for line, _ in lines)
    joined = "\n".join(text)
    prescription = bool(
        re.search(r"\b(?:Rx|prescription|patient|doctor|Dr\.|OD|BD|TDS|days|after food)\b", joined, re.I)
    )
    packaging = bool(re.search(r"\b(?:batch|mfg|expiry|manufacturer|manufactured|MRP)\b", joined, re.I))
    kind = (
        "prescription"
        if prescription and not packaging
        else "packaging"
        if packaging and not prescription
        else "uncertain"
    )
    if kind == "uncertain":
        warnings.append("document_uncertain")
    if any(m.name.confidence < 0.65 for m in medicines) or not medicines:
        warnings.append("unclear_reading")
    return DocumentReading(
        kind=kind,
        provider="google_vision" if all(p == "google_vision" for p in providers) else "local_or_mixed",
        handwriting_supported=all(p == "google_vision" for p in providers),
        pages=len(pages),
        medicines=medicines[:30],
        warnings=list(dict.fromkeys(warnings)),
        status="review_required" if medicines else "manual_required",
    )
