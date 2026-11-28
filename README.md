# MediVerify

A working React + FastAPI medicine comparison MVP, designed for India. It compares label details and runs a deliberately limited, sourced safety screen. It **does not establish clinical interchangeability or authorize treatment changes**.

The patient-first redesign adds name/photo entry, prescription/PDF reading, six languages, adjustable text and optional local speech. See [implementation, provider research, environment settings and limitations](docs/UX_REDESIGN.md). Medical translations await native clinical review. Local OCR reads printed English text; cloud handwriting recognition requires an optional server credential and consent for each upload.

The bundled product catalogue is synthetic. It is labelled throughout the interface, and clinical rules are disabled whenever a synthetic catalogue product is selected. Manually entered oral ibuprofen can exercise the small DailyMed-backed rule set. There is no comprehensive Indian medicine catalogue or equivalence feed.

## Quick start: Docker (recommended)

Install Docker Desktop with the Linux container engine running. From the project root:

```powershell
# Windows PowerShell
Copy-Item .env.example .env
# Edit .env and replace POSTGRES_PASSWORD with a long random alphanumeric value.
docker compose up --build -d
docker compose ps
Invoke-RestMethod http://localhost:8080/ready
```

```bash
# Linux / macOS
cp .env.example .env
# Edit .env and replace POSTGRES_PASSWORD with a long random alphanumeric value.
docker compose up --build -d
docker compose ps
curl -f http://localhost:8080/ready
```

Open **http://localhost:8080**. PostgreSQL is internal to Compose and persists in the `postgres_data` volume. Backend startup applies Alembic migrations and idempotently seeds the catalogue. Tesseract is included in the backend image. `docker compose down` stops services without deleting the database volume. Do not use `down -v` unless you intentionally want to delete it.

Only the frontend port is exposed, bound to loopback for local use. Put an HTTPS reverse proxy in front for deployment; see [deployment](docs/DEPLOYMENT.md).

## Local development without Docker

Requirements: Node.js 22 (22.16+), Python 3.12 or 3.13; Python 3.12 is the container/CI target. Older Python installations may not support the patched image-processing dependencies. SQLite is a development fallback, not the production database. Tesseract 5 is optional locally: if absent, uploads return a clear manual-entry fallback. On Windows set `TESSERACT_CMD` in `backend/.env` to the installed executable; Linux may install `tesseract-ocr` with its package manager.

PowerShell, terminal 1:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

PowerShell, terminal 2:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Linux/macOS, terminal 1:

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

Linux/macOS, terminal 2:

```bash
cd frontend
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Vite forwards `/api`, `/health` and `/ready` to the local backend. Backend OpenAPI: http://127.0.0.1:8000/docs. Avoid a bare file-server preview for API testing; use Vite development mode or the Compose frontend.

For PostgreSQL outside Docker, create a dedicated database and set `DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE` in `backend/.env`, adding `?sslmode=require` for a managed provider. URL-encode special password characters. Run the same migrations and seed command. Never point tests at the application database.

## Verify the workflow

1. Choose **Check my medicine**. Find `Demo Para A 500`, select the sample and confirm its name.
2. Choose Next, answer Yes to the replacement question, find `Demo Para 650`, select it and confirm.
3. Choose Next, then Skip for now. The report shows **Important difference**, unresolved product evidence and no clinical advice from synthetic records.
4. Unknown brands can use **Continue with this name**. Missing composition and identity stay unverified.
5. To exercise the limited sourced screen, select manually entered names and expand **Label details (optional)**. Add ibuprofen, 400 mg, salt `base`, tablet, oral, immediate release to each and confirm after editing. Add `warfarin 5 mg` in optional health. This is a software test, not a treatment example.
6. Upload packaging/prescription images or an unencrypted PDF. Review every reading, choose a name, correct it if necessary and confirm. Change language at any point without losing progress.

## Checks

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m alembic check
cd ../frontend
npm.cmd test
npm.cmd run lint
npm.cmd run build
npx.cmd playwright install chromium
# Start the backend on port 8000 first. Playwright starts Vite if needed.
npm.cmd run test:e2e
```

On Linux/macOS use the activated Python environment (`python`, `pytest`, `ruff`, `alembic`) and `npm`/`npx` without `.cmd`. The E2E suite exercises actual backend comparisons at desktop and mobile sizes. OCR response/error UI tests explicitly use mocked extraction; separate backend tests exercise parsing, ambiguity and failures. Actual Tesseract is tested separately in the container smoke check.

`TEST_DATABASE_URL` optionally targets a **disposable test PostgreSQL database**. The fixture creates and drops application tables; never use a production URL. CI provisions a dedicated PostgreSQL database. See [verification report](docs/VERIFICATION.md) for executed commands and limitations.

## Architecture

```text
frontend/src/            React pages, label editor, patient form, results
backend/app/models.py   Normalized catalogue, ingredients, rules, provenance
backend/app/services/   Comparison, safety, OCR, provider adapters
backend/app/data/       Explicit demo data and sourced rule content
backend/alembic/        Versioned database migration
backend/tests/          Domain, upload, API, provider and database tests
frontend/e2e/           Desktop/mobile browser journeys
docs/                   API, evidence, privacy, deployment, verification
```

React Router, TanStack Query, React Hook Form, Zod and Tailwind CSS support an accessible custom component system. Backend uses FastAPI, Pydantic, SQLAlchemy and Alembic. No account, server-side reports, saved health profiles or browser persistent storage are used. Images are validated, processed temporarily and closed. Results exist in browser memory and can be printed by the user.

The core is deterministic and works without an LLM or paid API. LLM explanations are deliberately not implemented in this MVP. `EXTERNAL_APIS_ENABLED` controls optional terminology/reference lookup; `OPENFDA_API_KEY` enables the openFDA adapter. These adapters are supplementary and do not silently populate clinical decisions. See [sources and integration scope](docs/SOURCES.md).

## Configuration

| Variable | Purpose |
|---|---|
| `APP_NAME`, `VITE_APP_NAME` | Configurable product name; frontend reads public backend config |
| `DATABASE_URL` | SQLAlchemy PostgreSQL DSN; defaults to local SQLite |
| `DEMO_MODE` | Seed/show synthetic products; `false` does not magically enable real coverage |
| `CORS_ORIGINS` | Comma-separated exact browser origins; no wildcard |
| `EXTERNAL_APIS_ENABLED` | Opt-in outbound terminology/reference requests |
| `OPENFDA_API_KEY` | Server-only API key, never a Vite variable |
| `TESSERACT_CMD` | Optional local executable path; never user-controlled |
| `RATE_LIMIT_PER_MINUTE` | Per-client application limit; single-process limiter |
| `SOURCE_MAX_AGE_DAYS` | Age of evidence retrieval before review is overdue |
| `VITE_API_BASE_URL` | Build-time backend origin; blank for same-origin Compose |

## Troubleshooting

- **Docker cannot connect:** start Docker Desktop, enable the Linux engine, and run `docker info` before Compose.
- **Database not ready:** inspect `docker compose logs backend` (no request bodies are logged), apply `docker compose exec backend python -m alembic upgrade head`, verify DB health and DSN. Do not print secrets in shared logs.
- **API unavailable:** check `/health`, then `/ready`; check `VITE_API_BASE_URL` and exact CORS origins. A frontend build is not a running backend.
- **OCR unavailable:** install Tesseract or use the backend container. Blurred or handwritten labels may still need manual entry. Only PNG/JPEG/WebP up to 5 MB and 12 million pixels are accepted.
- **Empty catalogue with demo off:** expected until a licensed, reviewed catalogue is imported. Manual entry remains available with unverified identity.
- **Rate limited:** wait one minute. Automated browser suites can run with `RATE_LIMIT_PER_MINUTE=1000` on a local backend. Keep public deployments protected at the proxy.
- **PowerShell blocks npm.ps1:** use `npm.cmd` and `npx.cmd`; no execution policy changes are needed.
- **npm 10 dependency-resolution error during updates:** the included lockfile supports `npm ci`. For dependency updates, `npx --yes npm@11 install` avoids the observed npm 10 peer-resolution crash.
- **OneDrive/Windows locked build or Python files:** stop the project's running servers before dependency changes. Build into a writable checkout. Do not disable system protections.

## Release boundary

This is a deployable evaluation MVP, not a clinically validated production service. Before patient-facing clinical use, complete licensed Indian catalogue integration, clinician-led rule/evidence review, product equivalence validation, privacy/legal review, penetration testing, operational monitoring and durable distributed rate limiting. Cropping, handwritten-prescription interpretation, accounts/saved history, comprehensive drug coverage and optional LLM explanations remain outside this release.
#   M e d i V e r i f y  
 