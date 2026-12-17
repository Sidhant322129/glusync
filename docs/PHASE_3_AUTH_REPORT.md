# GluSync — Phase 3 Authentication & Seed Report

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 3 — Authentication, Security Middleware, and Demo Seed  
**Date:** December 17, 2026  

> **Disclaimer:** GluSync is a hiring-assignment demonstration application, not a clinically validated medical system.

---

## 1. Implementation Summary

Phase 3 implements user registration, login, and protected profile retrieval using native `bcrypt`, `jsonwebtoken` (HS256), `zod` strict validation, and `express-rate-limit`, along with an idempotent `Asia/Kolkata` demo seed script. No glucose CRUD or report endpoints were added.

---

## 2. Files Created & Modified

- **Created:**
  - `backend/src/schemas/auth.schema.js` — Zod schemas for registration and login (`.strict()`, 72-byte UTF-8 password check).
  - `backend/src/middleware/validate.middleware.js` — Request body validation middleware.
  - `backend/src/utils/jwt.js` — HS256 JWT sign/verify helpers (`iss`, `aud`, `exp`, UUID `sub`).
  - `backend/src/middleware/auth.middleware.js` — Bearer token verification attaching `req.user.id`.
  - `backend/src/middleware/rateLimit.middleware.js` — IP rate limiters (`5/15m` register, `10/15m` login).
  - `backend/src/services/auth.service.js` — Registration, login (with dummy bcrypt timing guard), and profile lookup.
  - `backend/src/controllers/auth.controller.js` — HTTP handlers for `/register`, `/login`, `/me`.
  - `backend/src/routes/auth.routes.js` — `/api/auth` router.
  - `backend/scripts/seed.js` — Idempotent demo user & `Asia/Kolkata` sample readings seed script.
  - `backend/tests/auth.test.js` — 9 authentication & security test suites.
  - `docs/AUTHENTICATION.md` & `docs/PHASE_3_AUTH_REPORT.md`.
- **Modified:**
  - `backend/src/config/env.js` & `backend/.env.example` — Added `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_ROUNDS` validation & placeholders.
  - `backend/src/app.js` & `backend/src/server.js` — Mounted `/api/auth` and required `JWT_SECRET` on server startup.
  - `backend/package.json` & `backend/package-lock.json` — Installed `bcrypt`, `jsonwebtoken`, `zod`, `express-rate-limit`; removed `bcryptjs`; added `db:seed` and updated `test` script.
  - `backend/tests/database.integration.test.js` — Switched to native `bcrypt` and added test 24 for idempotent demo seeding.
  - `README.md` — Documented auth endpoints, env vars, demo credentials, and seed/test commands.

---

## 3. Automated Test, Lint & Build Results

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Backend Unit & Auth Tests | `cd backend; npm test` | **PASS** | 20/20 tests passed (11 health + 9 auth/security suites) |
| Backend DB Integration Tests | `cd backend; $env:RUN_DB_INTEGRATION_TESTS='true'; npm run test:db` | **PASS** | 23/23 subtests passed (24 scenarios incl. idempotent demo seed) |
| Backend ESLint | `cd backend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend ESLint | `cd frontend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend Production Build | `cd frontend; npm run build` | **PASS** | Built 103 modules to `frontend/dist/` |

---

## 4. Live Verification & Seed Results

- **Migration Repeat-Run (`npm run db:migrate`):** **PASS** (`Skipping already applied migration: 001_initial_schema.sql`)
- **Demo Seed (`npm run db:seed`):**
  - First run: **PASS** (`Demo seed complete (IST 2026-12-17): user=created, insertedReadings=27/27`)
  - Repeat run: **PASS** (`Demo seed complete (IST 2026-12-17): user=existing, insertedReadings=0/27`)
- **Live Auth Endpoints (ephemeral Express server + live Supabase PostgreSQL):** **PASS**
  - `POST /api/auth/register` → `201` (stored `password_hash` verified as `$2b$` bcrypt hash)
  - Duplicate `POST /api/auth/register` → `409`
  - `POST /api/auth/login` (valid) → `200`; (wrong password) → `401`
  - `GET /api/auth/me` (valid token) → `200`; (missing token) → `401`; (tampered token) → `401`
  - Demo login (`demo@example.com`) → `200`
  - Isolated test user deleted after verification; demo user & sample readings preserved.

---

## 5. Phase 2 Outstanding Checks & Resolutions

- Confirmed Phase 2 commits `60c837d`, `9006837`, `cc33aa7`, and `5f423dc` on `main`.
- Verified `schema_migrations`, `users`, and `glucose_readings` have `SELECT` revoked from `PUBLIC`, `anon`, and `authenticated`, and RLS enabled.
- Verified `migrate.js` advisory locking (`7249103`) and atomic `BEGIN`/`COMMIT` transaction wrapping.

---

## 6. Dependency Audit Findings

| Scope | Command | Result | Findings |
| :--- | :--- | :--- | :--- |
| Backend Production | `cd backend; npm audit --omit=dev` | **PASS** | 0 vulnerabilities |
| Backend Full (incl. Dev) | `cd backend; npm audit` | **INFO** | 2 moderate vulnerabilities in `minimatch` (`7.0.0 - 11.0.7`) via `nodemon` (devDependency only; no force upgrade) |
| Frontend Production | `cd frontend; npm audit --omit=dev` | **PASS** | 0 vulnerabilities |
| Frontend Full | `cd frontend; npm audit` | **PASS** | 0 vulnerabilities |

---

## 7. Security & Git Hygiene Checks

- `backend/.env` is ignored (`git check-ignore -v backend/.env` → `.gitignore:7:.env`) and never staged or printed.
- `git diff --check` passed with 0 issues.
- No JWTs, password hashes, or connection strings are logged or exposed in responses or reports.

---

## 8. Git Commits

Phase 3 local commits on `main` (not pushed to GitHub):
- `b3c5813` — `feat(auth): configure env validation, Zod schemas, and auth dependencies`
- `d1774df` — `feat(auth): add registration, JWT login, rate limiting, and profile endpoint`
- `98682c1` — `feat(seed): add idempotent demo user and IST sample readings`
- `3e4e7b8` — `test(auth): add authentication, security, and seed tests`
- `e2c9f73` — `docs: document authentication and Phase 3 verification` (amended with commit hashes)

---

## 9. Assumptions, Limitations & Blockers

- GluSync is a hiring-assignment demonstration, not a clinically validated medical system.
- No refresh tokens or token revocation lists are implemented in Phase 3.
- Phase 4 must enforce `WHERE user_id = $1` ownership checks on every glucose reading query.

---

## 10. Phase 3 Completion Checklist

- [x] Native `bcrypt`, `jsonwebtoken`, `zod`, and `express-rate-limit` installed; `bcryptjs` removed
- [x] `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_ROUNDS`, and `APP_TIMEZONE=Asia/Kolkata` validated
- [x] `POST /api/auth/register`, `POST /api/auth/login`, and `GET /api/auth/me` implemented and verified
- [x] Rate limiters (5/15m register, 10/15m login) enforced
- [x] Idempotent `backend/scripts/seed.js` (`npm run db:seed`) created and verified
- [x] 20/20 unit/auth tests and 23/23 DB integration subtests passing
- [x] `docs/AUTHENTICATION.md`, `docs/PHASE_3_AUTH_REPORT.md`, and `README.md` updated
