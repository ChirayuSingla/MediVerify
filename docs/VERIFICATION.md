# Build and verification report

Completed locally on 30 October 2026 (Asia/Calcutta). This report distinguishes executed checks from deployment preparation and future clinical work.

## Running application

- Frontend: http://127.0.0.1:8080
- Liveness: http://127.0.0.1:8080/health
- Readiness: http://127.0.0.1:8080/ready
- Stack: production Vite assets served by Nginx; FastAPI on Python 3.12; PostgreSQL 16; Tesseract 5 in the backend container.
- All three Compose services reported healthy. The application was left running for evaluation. Temporary development servers were stopped.
- No external/public deployment was performed. Vercel, Render and HTTPS/container deployment instructions are prepared, not remotely verified.

## Executed checks

| Check | Command / method | Final result |
|---|---|---|
| Backend domain/API/upload/database suite | `python -m pytest -q --tb=short -p no:cacheprovider` in the final Python 3.12 image, mounting `backend` read-only and using dedicated `mediverify_test` PostgreSQL database | **41 passed** |
| Backend lint | `python -m ruff check backend/app backend/tests` | Passed |
| Frontend component/form tests | `npm.cmd test` | **7 passed** |
| Frontend TypeScript and production bundle | `npm.cmd run build` (`tsc -b && vite build`) | Passed locally and in Docker |
| Desktop/mobile browser journeys | `E2E_BASE_URL=http://127.0.0.1:8080 npm run test:e2e` (PowerShell equivalent below) | **6 passed** against the production containers |
| Container builds and startup | `docker compose up --build -d` | Frontend/backend built; PostgreSQL, backend and frontend healthy |
| Initial migration and seed | `alembic upgrade head`, `python -m app.seed`, at backend startup | PostgreSQL revision `0001`; six labelled synthetic products |
| Migration/model consistency | `docker compose exec backend python -m alembic check` | No new upgrade operations detected |
| Actual OCR and API smoke | `scripts/container_smoke.py` piped to `docker compose exec -T -e PYTHONPATH=/app backend python -` | Synthetic rendered label read by actual Tesseract; review required; no automatic confirmation; comparison and no-persistence checks passed |
| Frontend vulnerability audit | `npm.cmd audit --audit-level=moderate` | Zero known vulnerabilities |
| Backend vulnerability audit | Exact final container `pip freeze` exported, then `python -m pip_audit --disable-pip --no-deps -r artifacts/backend-audit-requirements.txt` | No known vulnerabilities found |
| API schema | Generated from the running application's OpenAPI schema | `docs/openapi.json` exported |

Total: **54 passing automated tests**, plus migration, actual OCR, API, build and health smoke checks. No remaining test failures in the final runs.

The final backend audit checked the complete installed package list, including transitive dependencies, without resolving/installing those Linux/Python 3.12 packages into the host's older Python environment. This is an advisory check, not a penetration test or a guarantee that no vulnerabilities exist. Earlier audit findings were addressed with updated package versions, including Pillow 13.0.0 and pytest 9.2.0. Initial container audit attempts encountered a PATH issue and then an interrupted network response; the final exported-package audit completed successfully.

## Browser coverage and screenshots

The same three journeys ran at desktop and mobile sizes:

1. Demo catalogue → explicit label confirmation → actual comparison API → strength difference and synthetic-data limits → reload clears the report.
2. Manual ingredient/strength/salt/form/route/release entry → synthetic patient medication context → actual backend → unverified interchangeability plus a sourced potential interaction.
3. Upload → mocked OCR draft (explicitly a UI test fixture) → confirmation remains unchecked → controlled backend error → visible pending/error states and preserved entries.

The actual OCR engine was exercised separately by the container smoke test. The suite checks mobile document overflow; the comparison table intentionally scrolls horizontally within its container. Screenshots were visually inspected:

- [Desktop landing](../artifacts/desktop-home.png)
- [Desktop report](../artifacts/desktop-results.png)
- [Mobile landing](../artifacts/mobile-home.png)
- [Mobile report](../artifacts/mobile-results.png)

PowerShell browser command:

```powershell
cd frontend
$env:E2E_BASE_URL = 'http://127.0.0.1:8080'
npm.cmd run test:e2e
```

Actual OCR smoke command, from the project root:

```powershell
Get-Content -LiteralPath scripts/container_smoke.py -Raw |
  docker compose exec -T -e PYTHONPATH=/app backend python -
```

Linux/macOS equivalent:

```bash
docker compose exec -T -e PYTHONPATH=/app backend python - < scripts/container_smoke.py
```

## Warnings and environment constraints

- Backend tests emit one upstream Starlette deprecation warning about its HTTPX TestClient integration. The tests completed successfully.
- Vite/Rollup reports harmless annotation-placement warnings from Zod and removes those comments. The production build completes.
- Docker was initially installed but stopped; it was started for the actual container/PostgreSQL checks.
- The host's default Python is 3.10. The final patched dependencies require a newer Python; **use Docker or install Python 3.12/3.13**. The initial host virtual environment is not the verified final runtime.
- Initial browser selectors were corrected to use accessible combobox roles. A run started during a container restart failed with connection refusals; the final run after readiness passed all six cases.
- A later automatic execution-approval review timed out without executing the requested browser run. The permitted retry succeeded. No permission blocker remains.
- CI configuration is supplied but has not run on GitHub; there is no connected repository/PR or public deployment for this project.

## Completed MVP scope

Manual and combination-medicine entry, catalogue search, secure upload validation, OCR/candidate review, explicit confirmation, normalized comparisons, separate sourced limited safety checks, evidence/freshness display, privacy/terms/source pages, medicine information pages, printing, transient results, migrations, seeds, Docker, deployment manifests, API schema, CI and automated tests are implemented.

No patient details, images or reports are persisted by the application. The local Compose database password is generated in ignored `.env`; examples contain placeholders only. The workspace was not a Git repository and no files or secrets were committed or pushed.

## Explicitly unfinished / not claimed

- Comprehensive licensed Indian retail product coverage, live Indian authorization and product-pair equivalence evidence.
- Clinician-approved comprehensive contraindication/interaction data; current curated rules are a limited oral-ibuprofen subset plus exact user-entry matches.
- Clinical validation, regulatory classification/clearance, an operator-specific legal/privacy policy, independent security and accessibility audits, operational production monitoring and distributed quotas.
- Accounts, opt-in persistent history, authenticated saved profiles and deletion workflows. These are intentionally absent; adding persistence requires authorization/security design first.
- Reliable real-world handwritten-prescription recognition still requires credentialed validation. The redesign adds reversible image cropping and an opt-in handwriting-capable provider adapter; local OCR remains printed-text only.
- Optional LLM explanations. No LLM is needed for startup or the working core; no LLM adapter is enabled or claimed.
- Credentialed live openFDA validation and a licensed Indian provider integration. Disabled/missing-credential and provider-outage behaviour is tested; supplementary adapters never become equivalence proof.
- Real-world clinical deployment and public hosting. This is a functioning evaluation MVP, not a certified clinical service.

## Redesign verification (30–31 October 2026)

This section supersedes earlier UI descriptions. The active interface is `PatientApp.tsx`.

- Backend: 55 tests passed against the isolated PostgreSQL test database.
- Frontend unit tests: 16 passed; TypeScript/Vite build passed.
- Actual OCR: two PNG pages and a two-page PDF each produced three separate unconfirmed medicine readings. A blank image produced manual review. `scripts/document_smoke.py` uses only generated synthetic material.
- Browser coverage: **all 14 desktop/mobile journeys passed** against the final rebuilt app (22.4 seconds), including manual clinical findings, unknown current medicines, image editing, six-language layout checks and failure recovery.
- Screenshots: `artifacts/desktop-redesign-home.png`, `mobile-redesign-home.png`, result pages, Hindi large text and Tamil large text. Mobile home/Tamil screenshots were inspected visually; layout assertions check overflow.
- Live handwriting accuracy was not tested: no Google credential or representative handwriting corpus was supplied. Cloud contracts, consent, low-confidence handling and outages use explicit mocks.
- Native-speaking clinical translation review and supervised elderly-user testing remain outstanding. Key/number/placeholder tests do not substitute for these.

Final compatibility smoke also passed after the rebuild: actual packaging OCR returned an unconfirmed draft; comparison API and non-persistence behavior passed; PostgreSQL migration and six demo records passed.
