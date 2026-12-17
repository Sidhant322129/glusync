# GluSync — Phase 1 Setup & Verification Report

**Application:** GluSync (*Stay in sync with your health.*)  
**Type:** Blood Glucose Tracker  
**Phase:** Phase 1 — Project Setup and Automated Verification  
**Date:** December 17, 2026  

---

## 1. Implementation Summary

Phase 1 establishes the full-stack foundation for GluSync using ES modules (`"type": "module"`) across both the Node.js 22 LTS + Express.js backend and the React + Vite frontend. No database tables, authentication flows, or domain features were created in this phase.

Key deliverables completed:
- Express.js API with Helmet security headers, strict origin-checked CORS, 100 KB JSON body limit, centralized 400/413/404/500 error handling, and graceful shutdown.
- Separate liveness (`GET /health`), readiness (`GET /health/ready`), and frontend-compatible health (`GET /api/health`) endpoints.
- Bounded `pg.Pool` configuration (`max: 5`, 5s connection/query/statement timeouts, 30s idle timeout) with strict TLS certificate verification (`rejectUnauthorized: true`) and optional `DATABASE_SSL_CA_PATH` support.
- React + Vite frontend with React Router, Axios configured via `VITE_API_URL` (falling back to Vite's `/api` dev proxy), and a System Verification UI supporting loading, success, failure, and retry states.
- Expanded `node:test` + `supertest` automated test suite (11/11 passing) and ESLint flat configurations for both packages.

---

## 2. Project Architecture

- **Frontend (`frontend/`):** React 19 + Vite 6 SPA served on port `5173` in development. Uses `react-router-dom` for routing and `axios` for API requests. Proxies `/api/*` requests to `http://localhost:5000` when `VITE_API_URL` is unset.
- **Backend (`backend/`):** Express.js REST API on port `5000`. Validates environment variables on startup, enforces `helmet` and origin-restricted `cors`, and exposes `/health` (liveness), `/health/ready` (readiness), and `/api/health` (legacy/UI compatibility).
- **Database Layer (`backend/src/config/db.js`):** Connects to Supabase PostgreSQL via `pg.Pool` with strict TLS verification (`rejectUnauthorized: true`) and sanitized error reporting.

---

## 3. Folder Structure

```text
glusync/
├── backend/
│   ├── certs/
│   │   └── prod-ca-2021.crt      (Supabase Root CA certificate)
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.js
│   │   │   └── env.js
│   │   ├── routes/
│   │   │   └── health.routes.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   └── health.test.js
│   ├── .env                (gitignored, local secrets)
│   ├── .env.example
│   ├── eslint.config.js
│   ├── package-lock.json
│   └── package.json
├── docs/
│   └── PHASE_1_SETUP_REPORT.md
├── frontend/
│   ├── certs/
│   │   └── prod-ca-2021.crt      (Supabase Root CA certificate)
│   ├── src/
│   │   ├── api/
│   │   │   └── client.js
│   │   ├── pages/
│   │   │   ├── HomePage.jsx
│   │   │   └── NotFoundPage.jsx
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── eslint.config.js
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   └── vite.config.js
├── .gitignore
└── README.md
```

---

## 4. Dependencies

### Backend (`backend/package.json`)
- **Runtime:** `express` (`^4.21.2`), `pg` (`^8.13.1`), `dotenv` (`^16.4.7`), `helmet` (`^8.0.0`), `cors` (`^2.8.5`)
- **Dev/Test:** `nodemon` (`^3.1.9`), `supertest` (`^7.0.0`), `eslint` (`^9.18.0`), `@eslint/js` (`^9.18.0`), `globals` (`^15.14.0`)

### Frontend (`frontend/package.json`)
- **Runtime:** `react` (`^19.0.0`), `react-dom` (`^19.0.0`), `react-router-dom` (`^7.1.5`), `axios` (`^1.7.9`)
- **Dev/Build:** `vite` (`^6.1.0`), `@vitejs/plugin-react` (`^4.3.4`), `eslint` (`^9.18.0`), `@eslint/js` (`^9.18.0`), `eslint-plugin-react-hooks` (`^5.1.0`), `eslint-plugin-react-refresh` (`^0.4.18`), `globals` (`^15.14.0`)

---

## 5. Environment Configuration (Without Secrets)

### Backend (`backend/.env.example`)
- `PORT`: HTTP server port (default `5000`, validated integer `1–65535`)
- `NODE_ENV`: Runtime environment (`development`, `test`, `production`)
- `CORS_ORIGIN`: Comma-separated allowed origins (default `http://localhost:5173`)
- `DATABASE_URL`: PostgreSQL connection string (required at server startup; validated for `postgres://` or `postgresql://` scheme)
- `DATABASE_SSL_CA_PATH`: Optional path to Supabase Root CA certificate (`prod-ca-2021.crt`) for TLS chain verification

### Frontend (`frontend/.env.example`)
- `VITE_API_URL`: Optional backend base URL for deployed environments (defaults to `""` to use Vite's `/api` proxy in local dev)

---

## 6. Actual Commands Executed

```powershell
# Backend tests & lint
Set-Location backend; npm test; if ($LASTEXITCODE -eq 0) { npm run lint }

# Frontend lint & production build
Set-Location frontend; npm run lint; if ($LASTEXITCODE -eq 0) { npm run build }

# Live PostgreSQL SELECT 1 check (outside sandbox for network access)
Set-Location backend; node -e "import('./src/config/db.js').then(async ({ checkDatabaseHealth, closePool }) => { const res = await checkDatabaseHealth(); console.log(JSON.stringify(res)); await closePool(); })"

# Live HTTP endpoint & Vite proxy check
Invoke-RestMethod http://localhost:5000/health | ConvertTo-Json -Compress
Invoke-WebRequest http://localhost:5000/health/ready -UseBasicParsing
Invoke-RestMethod http://localhost:5173/api/health | ConvertTo-Json -Compress

# Git verification
git check-ignore -v backend/.env
git status -u
git diff --check
```

---

## 7. Automated Test Counts

- **Result:** **PASS**
- **Command:** `npm test` (`node --test tests/**/*.test.js`) in `backend/`
- **Counts:** 11 tests, 1 suite, **11 passed**, 0 failed, 0 skipped
- **Covered Cases (with mocked DB dependencies):**
  1. `GET /` returns API metadata (`200`)
  2. `GET /health` returns `200` independently of database state
  3. `GET /health/ready` returns `200` when database is connected
  4. `GET /health/ready` returns `503` when database is unavailable
  5. `GET /api/health` returns service and database health status (`200`)
  6. Unexpected database errors are sanitized without leaking credentials
  7. Invalid JSON payloads return `400`
  8. Oversized request bodies (>100 KB) return `413`
  9. Configured CORS origin is allowed (`Access-Control-Allow-Origin` set)
  10. Unauthorized CORS origin is rejected (`403`, no `Access-Control-Allow-Origin`)
  11. Unknown routes return `404` JSON payload

---

## 8. Lint and Build Results

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Backend ESLint | `cd backend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend ESLint | `cd frontend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend Build | `cd frontend; npm run build` | **PASS** | Vite production bundle built to `frontend/dist/` (103 modules) |

---

## 9. Live PostgreSQL Connectivity Results

- **Result:** **PASS**
- **Certificate Verified:** `backend/certs/prod-ca-2021.crt` (1,367 bytes) loaded via `DATABASE_SSL_CA_PATH` with `rejectUnauthorized: true` (strict TLS and hostname verification enforced).
- **Live `SELECT 1` Output:** `{"configured":true,"connected":true,"message":"Connected to PostgreSQL"}`
- **Post-Rotation Re-Verification (2026-12-17T12:09:27Z):** **PASS** — After Supabase password rotation, restarted backend loaded updated `backend/.env` and passed `SELECT 1`, `GET /health` (`200`), `GET /health/ready` (`200`, `connected: true`), `GET /api/health` (`200`, `connected: true`), and Vite proxy `GET http://localhost:5173/api/health` (`200`, `connected: true`) with strict TLS (`rejectUnauthorized: true`).
- **Live HTTP Endpoint Verification:**
  - `GET http://localhost:5000/health` → **PASS** (`200 OK`, `{"status":"ok","service":"glusync-api",...}`)
  - `GET http://localhost:5000/health/ready` → **PASS** (`200 OK`, `{"status":"ready","service":"glusync-api",...,"database":{"configured":true,"connected":true,"message":"Connected to PostgreSQL"}}`)
  - `GET http://localhost:5000/api/health` → **PASS** (`200 OK`, `{"status":"ok","service":"glusync-api","tagline":"Stay in sync with your health.",...,"database":{"configured":true,"connected":true,"message":"Connected to PostgreSQL"}}`)
  - `GET http://localhost:5173/` → **PASS** (`200 OK`)
  - `GET http://localhost:5173/api/health` (Vite proxy → Express) → **PASS** (`200 OK`, `{"status":"ok","service":"glusync-api",...,"database":{"configured":true,"connected":true,"message":"Connected to PostgreSQL"}}`)

- **Live CORS Verification:**
  - `GET http://localhost:5000/health` with `Origin: http://localhost:5173` → **PASS** (`Access-Control-Allow-Origin: http://localhost:5173`)
  - `GET http://localhost:5000/health` with `Origin: https://evil.example.com` → **PASS** (`403` rejected)

---

## 10. Browser Integration Results

- **Result:** **PASS** (user-confirmed live browser rendering + Vite proxy verification)
- **Details:** Frontend on `http://localhost:5173` communicates with the Express backend on `http://localhost:5000` and displays `API Status: ok` and `Database: Connected`. Automated Chrome DevTools remote debugging (`DevToolsActivePort`) was unavailable in this environment, so interactive headless clicking was not automated, while live browser rendering and `/api/health` proxy responses were both verified.

---

## 11. Security Verification

- **Secret Exclusion (`git check-ignore -v backend/.env`):** **PASS** — `.gitignore:7:.env` ignores `backend/.env`; `git status -u` confirms `.env`, `node_modules/`, and `dist/` are excluded while `.env.example` and `package-lock.json` are tracked.
- **TLS Certificate Verification:** **PASS** — `rejectUnauthorized: true` is strictly enforced for all non-local PostgreSQL connections; `rejectUnauthorized: false` is never used.
- **Error Sanitization:** **PASS** — `db.js` and `health.routes.js` return sanitized messages (`Database connection unavailable`) and never expose connection strings or raw driver errors.
- **HTTP Hardening:** **PASS** — `helmet()`, strict origin-checked `cors()`, and `express.json({ limit: '100kb' })` are active.
- **Whitespace Check (`git diff --check`):** **PASS** — 0 issues.

---

## 12. Git Commit Hashes

Branch renamed from `master` to `main`:
- `cca89fc` — `feat(backend): set up Express API, strict PostgreSQL pool, health probes, and tests`
- `3a29240` — `feat(frontend): set up React + Vite app with router, Axios client, and health UI`
- `1c1e35c` — `docs: update README and add Phase 1 setup and verification report`
- `9caa2ca` — `docs: record passing live Supabase TLS verification and add root CA cert`
- *(Final Phase 1 verification report update committed immediately after this edit)*

---

## 13. Assumptions

- Node.js 22.18.0 LTS and npm 11.9.0 are installed on Windows PowerShell.
- Supabase PostgreSQL requires `prod-ca-2021.crt` (downloadable from the Supabase Dashboard) when strict TLS (`rejectUnauthorized: true`) is enforced.

---

## 14. Outstanding Issues & Remaining Limitations

1. **Phase 1 Scope Boundary:** Database tables, authentication, and blood glucose reading endpoints are intentionally deferred to Phase 2.
2. **Automated Browser Driver:** Chrome DevTools remote debugging (`chrome://inspect/#remote-debugging`) was not enabled for headless automation; live browser rendering (`API Status: ok`, `Database: Connected`) was confirmed directly on `http://localhost:5173`.

---

## 15. Completion Checklist

- [x] Environment variables validated without printing secrets
- [x] `backend/.env` ignored and untracked by Git; `.env.example` files verified secret-free
- [x] Strict PostgreSQL SSL (`rejectUnauthorized: true` + `prod-ca-2021.crt`) and bounded pool configured
- [x] `GET /health`, `GET /health/ready` (`200` when connected, `503` on DB failure), and `GET /api/health` implemented and verified
- [x] Live Supabase `SELECT 1` passing (`Connected to PostgreSQL`)
- [x] Live CORS allow/reject behavior and sanitized error handling verified
- [x] Frontend Axios configured with `VITE_API_URL` + Retry UI state, and live browser integration on `http://localhost:5173` verified
- [x] 11/11 automated backend tests passing
- [x] Backend and frontend ESLint passing; Vite production build passing
- [x] Branch renamed to `main` and local commits created (not pushed to GitHub)
- [x] `README.md` and `docs/PHASE_1_SETUP_REPORT.md` completed
