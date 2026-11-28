# MediVerify

MediVerify is a patient-first medicine comparison and label-reading MVP built for evaluation in India. It helps people review the information printed on a prescribed medicine and a proposed replacement, then highlights differences and a small, sourced set of safety considerations.

> **Important:** MediVerify does not confirm that two medicines are clinically interchangeable, recommend a replacement, or authorize a treatment change. Do not start, stop, or change a prescribed medicine based on this app. Ask a pharmacist or prescriber to review the products and your situation.

## What it includes

- A guided flow for entering the prescribed medicine, a proposed replacement, and optional health information.
- Medicine search, unknown-name entry, and label detail review. Catalogue matches and OCR suggestions always require user confirmation.
- Camera, image, and prescription/document upload, with page previews and reviewable extracted text.
- Printed-text OCR using local Tesseract by default. Optional Google Cloud Vision OCR can be enabled by the operator; the user must consent for each upload before page images are sent to Google.
- Static interface translations in English, Hindi, Tamil, Telugu, Kannada, and Malayalam, plus optional device-local spoken reading.
- A deterministic comparison of ingredients, salt, strength, form, route, release type, and available product evidence.
- A deliberately small, cited safety screen. Missing or unrecognized information stays unverified or unassessed.
- Source and catalogue pages, a printable session report, and API documentation.

The bundled brand catalogue is synthetic demonstration data. Synthetic products are labelled in the interface and cannot generate patient-specific clinical findings. There is no comprehensive Indian medicine catalogue, authorization feed, bioequivalence database, or comprehensive interaction checker. Read the [evidence and integration notes](docs/SOURCES.md) and [privacy and safety notes](docs/PRIVACY_AND_SAFETY.md) before using or extending the app.

## Screenshots and product details

The patient workflow, accessibility choices, supported languages, OCR behavior, and provider research are described in [docs/UX_REDESIGN.md](docs/UX_REDESIGN.md). The project’s executed checks and their limits are recorded in [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Run with Docker Compose

Docker Compose is the quickest way to run the full application. Install Docker Desktop (Linux containers) or Docker Engine with the Compose plugin, then run these commands from the repository root.

**PowerShell:**

```powershell
Copy-Item .env.example .env
# Edit .env and replace POSTGRES_PASSWORD with a long random password.
docker compose up --build -d
docker compose ps
Invoke-RestMethod http://localhost:8080/ready
```

**Linux or macOS:**

```bash
cp .env.example .env
# Edit .env and replace POSTGRES_PASSWORD with a long random password.
docker compose up --build -d
docker compose ps
curl -f http://localhost:8080/ready
```

Open [http://localhost:8080](http://localhost:8080). Compose starts PostgreSQL, the FastAPI backend, and the Nginx-served frontend. The backend runs database migrations and seeds catalogue/source records at startup. PostgreSQL data persists in the `postgres_data` volume. `docker compose down` stops the services and keeps that volume; `docker compose down -v` deletes it and its data.

Only the frontend is published, on loopback port 8080. The database and backend are not published to the host. For a public deployment, put a maintained HTTPS reverse proxy in front and follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Local development

Requirements: Node.js 22 (22.16 or later recommended), Python 3.12 or 3.13, and Git. Python 3.12 is used by the backend container and CI. Local development uses SQLite by default; use PostgreSQL for deployment. Tesseract 5 and Poppler (`pdfinfo` and `pdftoppm`) are needed for local OCR and PDF reading. Without Tesseract, image recognition returns a manual-entry fallback. On Windows, set `TESSERACT_CMD` in `backend/.env` if Tesseract is not on `PATH`.

First, install and start the backend in one terminal.

**PowerShell:**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

**Linux or macOS:**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
python -m app.seed
uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

In a second terminal, install and start the frontend.

**PowerShell:**

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

**Linux or macOS:**

```bash
cd frontend
npm ci
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Vite forwards `/api`, `/health`, and `/ready` to the local backend. Interactive API docs are at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs). For a PostgreSQL development database, set `DATABASE_URL` in `backend/.env` to `postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE` and apply migrations. URL-encode special characters in the password. Never point tests at an application or production database.

## Try the workflow

1. Choose **Check my medicine** and search for a demonstration product such as `Demo Para A 500`; select it and review its details.
2. Continue to the proposed replacement and select `Demo Para 650`.
3. Continue through the optional health step and view the report. The synthetic records should show an important difference and unresolved product evidence; they do not produce clinical advice.
4. Try an unknown brand with **Continue with this name**. The app keeps its identity and composition unverified until you provide and confirm details.
5. To exercise the limited source-backed safety rules, enter a medicine manually and expand **Label details (optional)**. The included rule set covers only specific oral ibuprofen tablet label topics. The test data and rule scope are not a treatment example or a complete safety assessment.
6. Try a package photo or an unencrypted PDF. Check every extracted name and field against the original label before confirming. OCR output is only a draft; handwritten text may not be read correctly.

## API overview

The API is versioned under `/api/v1`. See [docs/API.md](docs/API.md), the interactive `/docs` page, or the generated [OpenAPI snapshot](docs/openapi.json) for request and response schemas.

| Endpoint | Purpose |
|---|---|
| `GET /health` | Process liveness |
| `GET /ready` | Database and migration readiness |
| `GET /api/v1/config` | Public app mode and feature availability |
| `GET /api/v1/medicines/search` | Search the local catalogue |
| `POST /api/v1/medicines/resolve` | Resolve a typed name to unconfirmed candidates |
| `GET /api/v1/medicines/{id}` | Read catalogue details and provenance |
| `POST /api/v1/medicines/identify` | Extract text from a medicine-package image |
| `POST /api/v1/documents/recognize` | Read image pages or a PDF prescription |
| `GET /api/v1/medicines/reference` | Query optional terminology/reference providers |
| `POST /api/v1/comparisons` | Compare two confirmed medicine entries and optional context |
| `GET /api/v1/comparisons/{id}` | Returns `410`; reports are not stored or retrievable |
| `POST /api/v1/safety/check` | Run the limited safety screen on confirmed entries |
| `GET /api/v1/sources` | List source provenance and review dates |

Typical error responses include `413` for oversized uploads, `415` for unsupported file types, `422` for invalid or unconfirmed input, `429` for rate limits, and `503` when readiness checks fail. The service does not accept arbitrary URLs for file import.

## Configuration

Copy the relevant example file and keep real secrets out of Git. The root `.env.example` configures Docker Compose; `backend/.env.example` configures a local API; `frontend/.env.example` configures the Vite build.

| Variable | Where | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | Root `.env` | Compose database password; replace the example value |
| `APP_NAME` | Backend/root | Public application name |
| `DATABASE_URL` | Backend | SQLAlchemy database connection; SQLite is the local default |
| `DEMO_MODE` | Backend/root | Show synthetic demonstration products; disabling it does not add real products |
| `CORS_ORIGINS` | Backend/root | Comma-separated exact browser origins |
| `EXTERNAL_APIS_ENABLED` | Backend/root | Enable optional terminology/reference lookups |
| `OPENFDA_API_KEY` | Backend secret | Optional server-side key for the openFDA adapter |
| `OCR_PROVIDER` | Backend/root | `local` by default; `google_vision` enables the optional cloud adapter |
| `GOOGLE_VISION_API_KEY` | Backend secret | Server-side key for optional, consent-based cloud OCR |
| `TESSERACT_CMD` | Backend | Optional local path to the Tesseract executable |
| `RATE_LIMIT_PER_MINUTE` | Backend | Per-client application rate limit; in-process, not distributed |
| `SOURCE_MAX_AGE_DAYS` | Backend | Evidence review age threshold |
| `VITE_API_BASE_URL` | Frontend build | API origin for separately hosted frontend; blank for same-origin Compose/Vite proxy |
| `VITE_APP_NAME` | Frontend build | Public frontend application name |

Never put API keys or database URLs in variables prefixed with `VITE_`; frontend build variables are public. Google Vision sends page pixels to Google only when the operator has configured the provider and the user gives consent for that upload. See [privacy and safety](docs/PRIVACY_AND_SAFETY.md) for data handling details.

## Architecture

```text
frontend/                 React 19 + TypeScript + Vite patient interface
  src/                    Guided flow, catalogue, upload, results, translations
  e2e/                    Playwright browser journeys
backend/                  FastAPI + Pydantic API
  app/models.py            SQLAlchemy catalogue, evidence, and rule models
  app/services/            Comparison, safety, identity, OCR, and provider logic
  app/data/catalogue.json  Synthetic catalogue and scoped source-backed rules
  alembic/                 Versioned database migrations
  tests/                   API, domain, upload, provider, and database tests
docs/                     API, deployment, privacy, evidence, and verification notes
scripts/                  Container and document smoke-check scripts
```

The frontend uses React Router, TanStack Query, React Hook Form, Zod, and Tailwind CSS. The backend uses FastAPI, SQLAlchemy, Alembic, and Pydantic. PostgreSQL is used in Compose; SQLite is supported for local development. Nginx serves the production frontend and proxies API requests. GitHub Actions configuration is in `.github/workflows`.

The comparison core is deterministic and does not require an LLM or paid API. Optional reference providers are supplementary; outages do not determine comparison results. No patient account, saved health profile, server-side comparison history, analytics SDK, or health-data browser storage is implemented. The report exists in browser memory for the current session and can be printed by the user.

## Evidence and clinical limits

- Demo brand names and catalogue entries are invented. No external source is fabricated for demo records.
- The included safety content is a small, scoped set of paraphrased topics from a cited DailyMed ibuprofen oral tablet label. It is not comprehensive and has not been approved as clinical guidance.
- Matching entered ingredients alone cannot prove product identity, authorization, bioequivalence, interchangeability, or patient-specific safety.
- Missing salt, strength, formulation, route, release type, source evidence, or patient details remain unknown; unknown is never treated as a clean result.
- Optional reference adapters cover US-oriented RxNorm terminology and openFDA label references. A complete licensed Indian retail catalogue is not connected.
- Translation text is static. Medical translations still require native clinical review.

See [docs/SOURCES.md](docs/SOURCES.md) for source scope, provider behavior, and guidance for adding a licensed catalogue. See [docs/PRIVACY_AND_SAFETY.md](docs/PRIVACY_AND_SAFETY.md) for privacy, security, and release considerations.

## Checks

Run the checks from the relevant project directory. These commands are documented for maintainers; they are not run automatically by this README.

```powershell
# Backend (from backend/ with the virtual environment installed)
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m alembic check

# Frontend (from frontend/ after npm ci)
npm.cmd test
npm.cmd run lint
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Use `python`/`pytest`/`ruff`/`alembic` and `npm`/`npx` without `.cmd` on Linux and macOS. The end-to-end browser journey needs a running backend; Playwright starts Vite when needed. `TEST_DATABASE_URL` may point only to a disposable test PostgreSQL database: the test fixture creates and drops tables. Never use a production database URL. CI provisions its own test database. For the executed results and known limits, see [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Deployment

For a single host, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Docker Compose, HTTPS proxy, database backup, and update guidance. `render.yaml` is a starting point for a Render API and managed database; `frontend/vercel.json` supports Vite SPA routes on Vercel. These files do not mean that a public deployment has been created. Provider usage may incur charges.

Before exposing a service publicly, configure TLS, exact CORS origins, upstream request and rate limits, log redaction, monitoring, backups, and recovery. The built-in per-process limiter is not a distributed anti-abuse system. This evaluation MVP is not a clinically validated production service; a real patient-facing release needs licensed regional data, clinical review and validation, privacy/legal review, and independent security and operational work.

## Troubleshooting

- **Docker is unavailable:** start Docker Desktop with its Linux container engine or start Docker Engine, then check `docker info`.
- **`/ready` fails:** inspect `docker compose logs backend`, confirm database health, and check migrations. Do not paste secret-bearing configuration into shared logs.
- **The frontend loads but API calls fail:** check backend `/health` and `/ready`, `VITE_API_BASE_URL`, and exact `CORS_ORIGINS` values.
- **OCR is unavailable or inaccurate:** install Tesseract and Poppler or use the backend container. Use a clear image and confirm all readings manually; handwriting may need manual entry.
- **Catalogue search is empty with demo mode off:** this is expected until a licensed catalogue is imported. Manual entry remains possible but identity is unverified.
- **Requests are rate limited:** wait and try again. Local automated browser runs can use a higher `RATE_LIMIT_PER_MINUTE`; keep public deployments protected at the edge.
- **PowerShell blocks `npm.ps1`:** run `npm.cmd` and `npx.cmd`; no execution-policy change is needed.
- **Windows or OneDrive locks build files:** stop project servers before changing dependencies or rebuilding.

## License

No license file is currently included. Unless a license is added, the repository has no explicit open-source license; contact the repository owner before reusing or redistributing it.
