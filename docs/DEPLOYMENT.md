# Deployment

No external hosting credentials are included and no public deployment is implied. This repository can run entirely in Docker. Clinical production use still requires the release work in [privacy and safety](PRIVACY_AND_SAFETY.md).

## Single host with Docker Compose

1. Use a maintained Linux host with Docker Compose, a private network and sufficient memory for OCR (start with at least 2 GB for this small stack; measure under load).
2. Copy the repository and create `.env` from `.env.example`. Generate a long, random, URL-safe database password. Keep this file out of Git and restrict permissions. Set the exact browser origin in `CORS_ORIGINS`.
3. `docker compose up --build -d` creates the PostgreSQL volume, applies migrations, seeds sources and demo records, and starts both services. Check `docker compose ps` and `curl -f http://127.0.0.1:8080/ready`.
4. Configure a maintained HTTPS reverse proxy on the host to forward to `127.0.0.1:8080`. Restrict inbound traffic to HTTPS; do not publish the database or backend ports. Set HSTS after verifying HTTPS operation.
5. Confirm the actual browser comparison path and inspect TLS, CSP and privacy-sensitive logging behaviour. Test upload rejection, provider outage, readiness failure and rate limiting.
6. Back up PostgreSQL with an appropriate encrypted, access-controlled retention policy. The database contains catalogue/evidence data, not health profiles. Test restoring backups into a separate environment. Never back up upload temp space.

For an application update, build the new images, take an appropriate DB backup, apply/review migrations, and roll services. The current initial migration is additive. Future destructive migrations need explicit review. With multiple backend replicas, run migrations once in a release job and move provider cache/rate limiting to shared infrastructure. The provided single-worker startup is intentionally simple.

## Vercel frontend + Render backend + managed PostgreSQL

Use the included `render.yaml` as a starting blueprint. It creates a database and Docker web service; plan availability/cost depends on the provider. [Render's blueprint specification](https://render.com/docs/blueprint-spec) is the source of truth. Deployment incurs provider charges; no paid resources were created by this build.

1. Create a managed PostgreSQL database. Copy its internal connection string into a server-side `DATABASE_URL`, replacing `postgresql://` (or `postgres://`) with `postgresql+psycopg://`. Preserve required TLS settings; use `sslmode=require` for external connections. Never expose this DSN to the frontend.
2. Deploy `backend/Dockerfile` with build context `backend`. It installs Python 3.12 and Tesseract. The command respects `PORT` when provided, runs migrations and seed, and starts Uvicorn without access logging. Configure health check `/ready`.
3. Set `APP_NAME=MediVerify`, `DEMO_MODE=true` for evaluation, and `EXTERNAL_APIS_ENABLED=false` initially. Set `CORS_ORIGINS=https://YOUR-FRONTEND-DOMAIN` exactly. Only configure `OPENFDA_API_KEY` in backend secrets if enabling that optional adapter.
4. Import the repository in Vercel with **root directory `frontend`**, framework Vite, build `npm run build`, output `dist`. The included `vercel.json` handles SPA routes. See [Vercel's Vite documentation](https://vercel.com/docs/frameworks/frontend/vite).
5. Set frontend build-time `VITE_API_BASE_URL=https://YOUR-BACKEND-DOMAIN` and `VITE_APP_NAME=MediVerify`. Rebuild after changes; Vite environment values are compiled into public JavaScript, so only public values belong here.
6. Configure a deployment-specific CSP allowing the API origin in `connect-src`, and keep the frame, referrer and content-type headers. Configure upstream rate limiting, request body/time limits and log redaction; Render's public backend must not rely solely on the process limiter for production protection.
7. Test `/health`, `/ready`, CORS from the actual frontend, client-side route reloads, image extraction and the complete comparison journey. Verify that error pages do not expose secrets and that profiles/images are not logged or retained.

Setting `DEMO_MODE=false` hides synthetic products. It does not create real medicine coverage. Import licensed, validated product data and scoped equivalence evidence before presenting a real catalogue. Leave explicit coverage limits visible.

## Exact health/migration checks

```bash
docker compose ps
docker compose exec backend python -m alembic current
docker compose exec backend python -m alembic check
docker compose exec backend python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/ready').read().decode())"
docker compose exec backend tesseract --version
```

These commands also work in PowerShell. Avoid `docker compose config` in shared logs: resolved configuration contains the database password. `docker compose config --quiet` validates without printing resolved secrets.

## Patient-first redesign update (31 October 2026)

The redesign adds `OCR_PROVIDER` (default `local`) and `GOOGLE_VISION_API_KEY` (empty by default). Both belong on the backend only; never prefix the secret with `VITE_`. Google OCR needs a configured key and per-upload consent. See [setup and validation limits](UX_REDESIGN.md).

Docker includes Poppler for PDF rendering. Public reverse proxies must allow the 21 MB multipart budget and 160-second OCR response timeout. The app limits each file to 5 MB and total pages to four. No public deployment or clinical certification is implied by the local build.
