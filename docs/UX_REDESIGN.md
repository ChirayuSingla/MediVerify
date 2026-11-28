# Patient-first redesign

Implemented and verified locally, 30–31 October 2026. The application remains an evaluation MVP, not a clinically validated substitution service.

## Delivered behavior

- Two large home choices: medicine name/packaging and doctor's prescription. The prescription path prioritizes uploads. Both accept images and use automatic document classification.
- Three steps: original medicine, pharmacist's replacement, optional health information. A name alone is enough to continue. Ingredient/strength/form/route/release fields are optional disclosures.
- Catalogue suggestions show name, strength, manufacturer and sample status. Selecting a record fills its recorded composition. Unknown names remain unresolved; no identity or composition is invented.
- Camera capture, gallery, four-page image/PDF uploads, image previews, rotation, reversible symmetric edge cropping, replacement/removal. Each file is at most 5 MB. PDFs show a file card in the browser and are rasterized on the server.
- Prescription readings retain page number, medicine name, literal strength/dose/frequency/duration/food text when found, and confidence for every extracted field. No medicine is automatically confirmed. Choose one medicine for comparison; other readings remain available when changing the selection.
- English, Hindi, Tamil, Telugu, Kannada and Malayalam static i18next resources, including known rule summaries. Language switching preserves entries and reports. Names, units, numbers and original source quotations are preserved. Only language preference goes into localStorage.
- 18 px body text with 22/26 px options, large controls, visible focus, labelled inputs, Back/Next and optional guided reading.
- Optional health questions distinguish yes/no/unknown. Other medicines accept names, photos or prescriptions. Unknown current brands are explicitly reported as unassessed. Pregnancy/breastfeeding questions appear in a voluntary disclosure.
- Three result outcomes, plain-language explanations, separate health findings, expandable source evidence/dates and printing. Catalogue/product/source pages remain accessible. Reports remain session-only.
- Opt-in speech with replay, pause/resume and stop, restricted to a device-local voice matching the chosen language. No remote voice or silent English fallback.

## Main changed files

| Layer | Files |
|---|---|
| Patient flow/results | `frontend/src/PatientApp.tsx`, `patient.css`, `main.tsx` |
| Medicine and document inputs | `MedicinePicker.tsx`, `DocumentUpload.tsx` |
| Translation/speech/catalogue | `i18n.ts`, `Speech.tsx`, `Catalogue.tsx` |
| API contracts | `backend/app/recognition_schemas.py`, `schemas.py`, `main.py`, `frontend/src/types.ts` |
| Document recognition | `backend/app/services/document_ocr.py`, `prescription.py` |
| Identity/safety | `backend/app/services/identity.py`, `safety.py`; the comparison engine is preserved |
| Tests | `backend/tests/test_documents.py`, `frontend/src/PatientApp.test.tsx`, `frontend/e2e/journey.spec.ts`, `scripts/document_smoke.py` |
| Deployment | Both `.env.example` files, Dockerfile, Compose, Nginx, Render manifest, GitHub CI |

The old frontend components remain as reference and regression coverage; `main.tsx` mounts `PatientApp`.

## Handwriting provider investigation

Checked 30 October 2026. Vendor capability is not evidence of clinical prescription accuracy. No paid resources or credentials were created.

| Provider | Capability and tradeoff | Status |
|---|---|---|
| Google Cloud Vision | Document text detection supports handwriting and structured word output. Published standard tier: first 1,000 units/month free, then $1.50 per 1,000 in the next tier. Online image content is processed in memory; provider metadata practices still apply. | Opt-in adapter implemented and contract-tested; no live key available. |
| Azure Document Intelligence Read | Printed/handwritten text, PDFs and confidence. Regional page pricing; no fixed price is asserted because the public rate card renders variable values. Analysis inputs/results are retained 24 hours; early deletion API available. | Researched, not installed. |
| AWS Textract | DetectDocumentText reads handwriting; documented handwriting support is English. Page-based, region/API-dependent pricing. Shared-responsibility, account and storage controls need review. | Researched, not installed. |
| PaddleOCR PP-OCRv5 | Local inference with documented Chinese/English handwriting improvements. Self-hosting avoids metered cloud calls but requires compute/model maintenance and script-specific evaluation. | Researched, not installed. |
| Tesseract | Bundled local printed English OCR; no external image transfer or per-page cloud fee. Not reliable medical handwriting recognition. | Default; actual integration-tested. |

Primary references: [Google handwriting](https://cloud.google.com/vision/docs/handwriting), [pricing](https://cloud.google.com/vision/pricing), [data usage](https://cloud.google.com/vision/docs/data-usage); [Azure Read](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/read?view=doc-intel-4.0.0), [pricing](https://azure.microsoft.com/en-us/pricing/details/document-intelligence/), [retention](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/document-intelligence/data-privacy-security); [Textract limits](https://docs.aws.amazon.com/textract/latest/dg/limits-document.html), [pricing](https://aws.amazon.com/textract/pricing/), [privacy](https://docs.aws.amazon.com/textract/latest/dg/data-protection.html); [PaddleOCR model documentation](https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/algorithm/PP-OCRv5/PP-OCRv5.en.md).

## Run and configure

Keep an existing `.env` and database volume. From the project root:

```powershell
docker compose up -d --build
docker compose ps
Invoke-RestMethod http://127.0.0.1:8080/ready
```

Open `http://127.0.0.1:8080`. First-time installations should follow README to create `.env` and a strong database password. Do not overwrite an existing `.env` during an upgrade.

Default settings require no OCR service account:

```dotenv
OCR_PROVIDER=local
GOOGLE_VISION_API_KEY=
```

To enable the handwriting-capable adapter, an operator must configure a Google Cloud project, Vision API, billing and a restricted server-side API key:

```dotenv
OCR_PROVIDER=google_vision
GOOGLE_VISION_API_KEY=<server-secret>
```

Recreate the backend after changing settings. The UI then offers explicit per-upload Google Vision consent. Without consent the request stays local. Consent resets after reading or changing pages. The adapter sends freshly encoded page pixels, not health-question answers, to one fixed HTTPS endpoint; the key is a header. Provider errors fall back to local printed OCR with an explicit warning. Drug reference APIs still use the separate `EXTERNAL_APIS_ENABLED` setting.

Docker includes Tesseract and Poppler. Local Python development also needs `pdfinfo` and `pdftoppm` on PATH. Limits: four total pages, 5 MB/file, 12 million input pixels, 2,400-pixel raster edges, two simultaneous document requests per backend process. Rendering/OCR have subprocess timeouts. Temporary files are deleted and Compose uses a bounded tmpfs. Nginx accepts up to 21 MB and waits up to 160 seconds.

Compose remains loopback-only. Follow `DEPLOYMENT.md` for HTTPS/public hosting and duplicate the body/time limits at the edge. The Render manifest describes the API; the frontend still needs its host and API URL. No public deployment was performed.

## Verification

- **55 backend tests passed** against isolated PostgreSQL `mediverify_test`: original 41 plus 14 new cases.
- **16 frontend unit tests passed**, including translation key/placeholder checks, selected numerical thresholds, preserved drug names, local-only voice controls and session state.
- TypeScript/Vite production build and Ruff passed.
- Actual Tesseract/Poppler smoke: two image pages and a two-page PDF each yielded three separate unconfirmed medicines. Blank image returned manual review.
- **14 desktop/mobile browser journeys passed** against the final rebuilt app. Screenshots are documented in `VERIFICATION.md`. Mocked OCR/provider responses are explicitly distinguished from actual OCR.

Run checks:

```powershell
# Frontend
cd frontend
npm.cmd run build
npm.cmd test
$env:E2E_BASE_URL='http://127.0.0.1:8080'
npm.cmd run test:e2e
cd ..
Get-Content scripts/document_smoke.py -Raw | docker compose exec -T -e PYTHONPATH=/app backend python -
```

Backend regression tests must use an isolated database ending in `_test`; the fixture refuses other persistent targets. See the existing test instructions and CI for setup.

| Requested scenario | Evidence or limit |
|---|---|
| Name-only entry | Unit and real-backend browser flow; unknown names stay unverified. |
| Medicine photo | Existing actual packaging OCR smoke and shared image validation. |
| Printed prescription | Actual Tesseract/PDF smoke and parser tests. |
| Handwritten prescription | Adapter contract, consent and outage tests only; live accuracy not measured without credentials and representative examples. |
| Multi-page/multi-medicine | Actual two-page PNG/PDF smoke, separate page-indexed readings. |
| Blur/unreadable text | Low-confidence and blank-image paths; no validated blur or omission detector claimed. |
| Multiple boxes | Multiple medicine lines can be reviewed separately; overlapping layouts may need separate photos. |
| Uncertain handwriting | Mock low-confidence browser flow requires review and explicit confirmation. |
| Hindi/Tamil | Entries and confirmation retained; 26 px screenshots inspected. |
| Mobile/large text | Desktop/mobile browser layout and overflow checks. |
| Voice | Matching local voice, replay/pause/resume/stop, no remote fallback tested; installed voices vary. |
| Skipped health | Unknown values verified in payload/backend, distinct from No. |
| Unknown current medicine | Explicit unassessed list in backend/report. |
| Strength/form/release changes | Preserved engine tests and real-browser strength/release comparisons. |
| Outages | Provider fallback and browser server-error preservation tests. |
| Image editing | Reversible rotation/cropping and removal browser checks. |

## Outstanding release validation

**Medical translations are provisional.** Tests verify keys, placeholders, names and selected numbers, not medical accuracy or natural-language negation. The UI discloses pending review. Do not publish translated medical content for patient reliance until native-speaking pharmacists/clinicians sign off each language and exact resource revision. No professional review is claimed. Review `caution`, outcomes/explanations, `incomplete`, OCR warnings, every `ibu-*` entry, allergy/duplicate messages and unknown states. Record reviewer, revision/date, back-translation and mobile-context findings. Original source evidence remains English in labelled disclosures.

The prescription parser uses conservative English/Latin-name patterns. Field confidence is the lowest word confidence on its line, reused for extracted fields; it is not calibrated clinical probability. Missing fields remain null and abbreviations are retained, not interpreted as a regimen. Handwriting needs validation on representative de-identified scripts, mixed languages, rare names and image-quality failures against clinician-adjudicated ground truth.

The catalogue is still synthetic and limited. Licensed current Indian product/equivalence data is required before real substitution claims. Camera behavior and speech need real Android/iOS checks. No supervised elderly-user study, medical translation sign-off or accessibility certification has been completed.
