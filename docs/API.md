# API contract

Interactive schema: `/docs`; machine-readable schema: `/openapi.json`. Generated snapshot: `docs/openapi.json`. No authentication is needed because this MVP stores no patient profiles or reports. Adding persistence requires an ownership/authentication design first.

| Endpoint | Behaviour |
|---|---|
| `GET /health` | Process liveness, no sensitive configuration |
| `GET /ready` | Database connectivity and migration revision; 503 if unavailable |
| `GET /api/v1/config` | Public name, mode and persistence policy |
| `POST /api/v1/medicines/resolve` | JSON `{ "name": "..." }`; unconfirmed catalogue candidates and unknown/ambiguous/single_candidate status |
| `POST /api/v1/documents/recognize` | Multipart `files`, optional `cloud_consent`; four pages and 5 MB/file; typed readings, confidence and warning codes |
| `GET /api/v1/medicines/search?q=&page=1&page_size=10` | Local catalogue, ingredient search, total and pagination; max 50/page |
| `GET /api/v1/medicines/{id}` | Catalogue fields and provenance; 404 if absent |
| `GET /api/v1/medicines/reference?q=ibuprofen` | Optional provider results, availability and limitations; not clinical findings |
| `POST /api/v1/medicines/identify` | Multipart `file`; PNG/JPEG/WebP; 5 MB and 12 MP bounds; review/manual-required response |
| `POST /api/v1/comparisons` | Confirmed prescribed and alternative details plus optional patient context; ephemeral report |
| `GET /api/v1/comparisons/{id}` | Always 410: reports are not persisted |
| `POST /api/v1/safety/check` | One/two confirmed medicine details plus optional patient context; always explicitly incomplete |
| `GET /api/v1/sources` | Provenance, scope, dates, synthetic and freshness flags |

Example request (synthetic patient context, not a treatment recommendation):

```json
{
  "prescribed": {
    "name": "Entered label A",
    "ingredients": [{"name":"ibuprofen","salt":"base","strength":"400","unit":"mg","per":"1","basis":"unit"}],
    "form":"tablet", "route":"oral", "release":"immediate", "confirmed":true
  },
  "alternative": {
    "name": "Entered label B",
    "ingredients": [{"name":"ibuprofen","salt":"base","strength":"400","unit":"mg","per":"1","basis":"unit"}],
    "form":"tablet", "route":"oral", "release":"immediate", "confirmed":true
  },
  "patient": {"age":68,"current_medicines":["warfarin 5 mg"],"pregnancy":"not_applicable","breastfeeding":"not_applicable"}
}
```

Strengths use decimal strings; g/mg/mcg are converted to a common mass basis. Concentrations include an explicit denominator (`per`) and basis (`unit`, `ml`, `g`). IU, mmol and percentage units are never converted to mass. Unknown strength, salt, form, route or release stays unverified. Ingredient comparisons use exact normalization; fuzzy searches and OCR suggestions never confirm identity.

Results include eight independently reported dimensions, `status`, a separate `safety` object, evidence, limitations and a non-retrievable report reference. Product evidence is loaded from the server database, never accepted as trusted client flags. Even genuine catalogue records require unchanged details, fresh non-synthetic evidence and a scoped product-pair equivalence record to reach `VERIFIED_CRITERIA_MATCH`.

Errors: 413 body/image too large; 415 unsupported MIME; 422 invalid input/image or unconfirmed details; 429 rate limit; 503 readiness failure; 500 generic internal failure. Validation errors identify fields without echoing submitted values. Upload filenames are ignored. Arbitrary URL ingestion is unsupported. External provider URLs are fixed in adapters.

Health-related JSON is bounded to 128 KB before parsing; upload request envelopes to 5 MB + 64 KB before multipart parsing. File content is additionally capped at 5 MB. Responses use `Cache-Control: no-store`; proxy logging is disabled. Rate limiting is single-process with a bounded client map. The Compose edge proxy adds per-IP limiting; do not expose the backend publicly without equivalent controls.

API additions: `GET /api/v1/config` also exposes `cloud_ocr_available` and `document_max_pages`, without secrets. Patient objects accept `conditions_answer`, `allergies_answer`, and `current_medicines_answer` as `yes`/`no`/`unknown` (default unknown). Existing callers remain compatible. Safety results add stable `message_key` values on findings and an `unassessed_medicines` list. These additions do not change the comparison engine's evidence gate.
