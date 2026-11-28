import asyncio
import time
from threading import BoundedSemaphore
from collections import OrderedDict, deque
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from .config import settings
from .db import get_db
from .models import Product, Source
from .catalog import search, product_view, evidence
from .schemas import (
    ComparisonRequest,
    ComparisonReport,
    SafetyRequest,
    SafetyReport,
    ProductView,
    SearchResponse,
    Identification,
    Evidence,
)
from .services.comparison import compare
from .services.safety import safety_check
from .services.ocr import identify, MAX_BYTES
from .services.providers import RxNormProvider, OpenFDAProvider, IndianCatalogueProvider, LookupResult
from .recognition_schemas import ResolveRequest, DocumentReading
from .services.document_ocr import pages, MAX_PAGES
from .services.prescription import recognize

app = FastAPI(
    title=settings().app_name,
    version="0.1.0",
    description="Medicine information MVP. No clinical clearance or comprehensive Indian catalogue.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings().cors_origins.split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
requests_by_ip = OrderedDict()
document_slots = BoundedSemaphore(2)


class BodyLimitMiddleware:
    """Enforce streaming body limits before multipart parsing, including chunked requests."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        limit = MAX_BYTES + 65536 if scope["path"].endswith("/identify") else 128 * 1024
        if scope["path"].endswith("/documents/recognize"):
            limit = MAX_BYTES * MAX_PAGES + 65536
        size = 0
        messages = []
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            size += len(message.get("body", b""))
            if size > limit:
                return await JSONResponse({"detail": "Request exceeds the upload limit."}, status_code=413)(
                    scope, receive, send
                )
            messages.append(message)
            if not message.get("more_body", False):
                break

        async def buffered_receive():
            if messages:
                return messages.pop(0)
            return await receive()

        await self.app(scope, buffered_receive, send)


app.add_middleware(BodyLimitMiddleware)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        bucket = requests_by_ip.setdefault(ip, deque())
        while bucket and bucket[0] <= now - 60:
            bucket.popleft()
        if len(bucket) >= settings().rate_limit_per_minute:
            return JSONResponse(
                {"detail": "Too many requests. Please retry in a minute."}, 429, headers={"Retry-After": "60"}
            )
        bucket.append(now)
        requests_by_ip.move_to_end(ip)
        while len(requests_by_ip) > 10000:
            requests_by_ip.popitem(last=False)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    # Pydantic's default response includes submitted values. Do not echo sensitive inputs.
    return JSONResponse(
        status_code=422,
        content={
            "detail": "Some fields are invalid. Review medicine details and patient information.",
            "errors": [{"field": ".".join(map(str, e["loc"])), "type": e["type"]} for e in exc.errors()],
        },
    )


@app.exception_handler(Exception)
async def unexpected_error(request, exc):
    return JSONResponse(status_code=500, content={"detail": "The request could not be completed. Please try again."})


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/ready")
def ready(db: Session = Depends(get_db)):
    try:
        version = db.execute(text("SELECT version_num FROM alembic_version")).scalar()
        if version != "0001":
            raise RuntimeError("Migration required")
        db.execute(select(Source.id).limit(1))
        return {"status": "ready"}
    except Exception:
        raise HTTPException(503, "Database is not ready. Apply migrations.") from None


@app.get("/api/v1/config")
def config():
    return {
        "app_name": settings().app_name,
        "demo_mode": settings().demo_mode,
        "persistence": "none",
        "cloud_ocr_available": bool(settings().ocr_provider == "google_vision" and settings().google_vision_api_key),
        "document_max_pages": MAX_PAGES,
    }


@app.post("/api/v1/documents/recognize", response_model=DocumentReading)
def recognize_document(
    files: list[UploadFile] = File(...), cloud_consent: bool = Form(False), db: Session = Depends(get_db)
):
    acquired = document_slots.acquire(blocking=False)
    try:
        if not acquired:
            raise HTTPException(503, "reader_busy")
        if not 1 <= len(files) <= MAX_PAGES:
            raise HTTPException(422, "page_limit")
        images = []
        for upload in files:
            data = upload.file.read(MAX_BYTES + 1)
            images.extend(pages(data, upload.content_type or ""))
            if len(images) > MAX_PAGES:
                raise HTTPException(422, "page_limit")
        if not images:
            raise HTTPException(422, "empty_document")
        return recognize(images, cloud_consent, db)
    finally:
        if acquired:
            document_slots.release()
        for upload in files:
            upload.file.close()


@app.post("/api/v1/medicines/resolve")
def resolve_medicine(request: ResolveRequest, db: Session = Depends(get_db)):
    items, total = search(db, request.name, page_size=8)
    return {"status": "single_candidate" if total == 1 else "ambiguous" if total else "unknown", "candidates": items}


@app.get("/api/v1/medicines/search", response_model=SearchResponse)
def medicine_search(
    q: str = Query(default="", max_length=120),
    page: int = Query(1, ge=1, le=10000),
    page_size: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    items, total = search(db, q, page, page_size)
    return SearchResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        mode="demonstration" if settings().demo_mode else "limited_catalogue",
    )


@app.get("/api/v1/medicines/reference", response_model=list[LookupResult])
async def references(q: str = Query(min_length=2, max_length=120)):
    return await asyncio.gather(
        *(p.lookup(q) for p in (RxNormProvider(), OpenFDAProvider(), IndianCatalogueProvider()))
    )


@app.get("/api/v1/medicines/{product_id}", response_model=ProductView)
def medicine(product_id: str, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if not product or (product.synthetic and not settings().demo_mode):
        raise HTTPException(404, "Medicine not found.")
    return product_view(product, db)


@app.post("/api/v1/medicines/identify", response_model=Identification)
def identify_medicine(file: UploadFile = File(...), db: Session = Depends(get_db)):
    try:
        data = file.file.read(MAX_BYTES + 1)
        return identify(data, file.content_type, db)
    finally:
        file.file.close()


@app.post("/api/v1/comparisons", response_model=ComparisonReport)
def comparison(payload: ComparisonRequest, db: Session = Depends(get_db)):
    if not payload.prescribed.confirmed or not payload.alternative.confirmed:
        raise HTTPException(422, "Confirm both medicines against their labels before comparing.")
    checks, status, demo, sources = compare(payload.prescribed, payload.alternative, db)
    safety = safety_check([payload.prescribed, payload.alternative], payload.patient, db)
    for finding in safety.findings:
        sources.extend(finding.evidence)
    summaries = {
        "IMPORTANT_DIFFERENCE_FOUND": "The entered products differ in one or more checked criteria. Ask a pharmacist or prescriber to review the differences.",
        "UNABLE_TO_VERIFY": "The available information cannot establish interchangeability. Matching entered details alone is insufficient.",
        "VERIFIED_CRITERIA_MATCH": "The documented comparison criteria match within the cited evidence scope. This is not patient-specific safety clearance.",
    }
    return ComparisonReport(
        id=str(uuid4()),
        created_at=datetime.now(timezone.utc),
        status=status,
        demo=demo,
        prescribed=payload.prescribed,
        alternative=payload.alternative,
        checks=checks,
        safety=safety,
        summary=summaries[status],
        sources=list({s.id: s for s in sources}.values()),
        limitations=[
            "Do not start, stop or change a prescribed medicine solely on this report.",
            "No comprehensive Indian product, authorization, bioequivalence or interaction database is connected.",
            "This report and your health profile are not saved by the server. Reloading clears the report.",
            "AI-generated medical advice is disabled; comparisons use explicit deterministic rules.",
        ],
    )


@app.get("/api/v1/comparisons/{comparison_id}")
def unsaved_comparison(comparison_id: str):
    raise HTTPException(410, "Comparisons are not stored. Run a new comparison; the reference is not a retrieval link.")


@app.post("/api/v1/safety/check", response_model=SafetyReport)
def check_safety(payload: SafetyRequest, db: Session = Depends(get_db)):
    if any(not m.confirmed for m in payload.medicines):
        raise HTTPException(422, "Confirm medicine details before checking.")
    return safety_check(payload.medicines, payload.patient, db)


@app.get("/api/v1/sources", response_model=list[Evidence])
def sources(db: Session = Depends(get_db)):
    return [evidence(s) for s in db.scalars(select(Source)).all()]
