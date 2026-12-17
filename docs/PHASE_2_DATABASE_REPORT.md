# GluSync — Phase 2 Database Verification Report

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 2 — PostgreSQL Schema, Migration Tooling, and Database Verification  
**Date:** December 17, 2026  

---

## 1. Implementation Summary

Phase 2 implements the PostgreSQL schema, atomic migration runner, security hardening, and isolated database integration test suite for GluSync without introducing authentication, CRUD APIs, or report endpoints.

---

## 2. Files Created or Modified

- **Created:**
  - `backend/database/migrations/001_initial_schema.sql` — Transaction-wrapped schema for `users` and `glucose_readings`, named constraints, `updated_at` triggers, `Asia/Kolkata` future-date trigger, RLS enablement, and role revocations.
  - `backend/scripts/migrate.js` — Advisory-locked, idempotent migration runner with `schema_migrations` tracking and non-destructive pre-flight schema inspection.
  - `backend/tests/database.integration.test.js` — 22 integration subtests (covering 23 database verification scenarios) using isolated transactions with `ROLLBACK` and `SAVEPOINT`s.
  - `docs/DATABASE_SCHEMA.md` — Mermaid ER diagram, schema reference, index/RLS/trigger documentation, and Phase 3 demo seed plan.
  - `docs/PHASE_2_DATABASE_REPORT.md` — This verification report.
- **Modified:**
  - `backend/src/config/env.js` — Added `APP_TIMEZONE=Asia/Kolkata` validation.
  - `backend/.env.example` — Added `APP_TIMEZONE=Asia/Kolkata`.
  - `backend/package.json` & `backend/package-lock.json` — Added `bcryptjs`, `db:migrate`, and `test:db` scripts.
  - `README.md` — Added database setup, migration, and integration test instructions.

---

## 3. Actual Migration Results

- **First Run (`npm run db:migrate`):** **PASS** — `Applied migration: 001_initial_schema.sql`
- **Repeat Run (`npm run db:migrate`):** **PASS** — `Skipping already applied migration: 001_initial_schema.sql`

---

## 4. Actual Database Metadata Verification

Queried live `information_schema` and `pg_catalog` on Supabase PostgreSQL:
- **Tables & Columns:** `users` (6 columns), `glucose_readings` (7 columns), `schema_migrations` (2 columns) — **PASS**
- **Constraints:** `users_pkey`, `users_email_unique`, `users_name_not_empty`, `users_email_normalized`, `glucose_readings_pkey`, `readings_user_fk`, `readings_valid_glucose`, `readings_valid_slot`, `readings_unique_daily_slot` — **PASS**
- **Indexes:** `users_pkey`, `users_email_unique`, `glucose_readings_pkey`, `readings_unique_daily_slot`, `schema_migrations_pkey` — **PASS**
- **Triggers:** `trg_users_updated_at` (`BEFORE UPDATE`), `trg_glucose_readings_updated_at` (`BEFORE UPDATE`), `trg_readings_no_future_date` (`BEFORE INSERT OR UPDATE`) — **PASS**
- **RLS & Role Privileges:**
  - `relrowsecurity = true` on `public.users`, `public.glucose_readings`, and `public.schema_migrations` — **PASS**
  - `has_table_privilege` for `PUBLIC`, `anon`, and `authenticated` on `public.users`, `public.glucose_readings`, and `public.schema_migrations` all return `false` — **PASS**
- **Migration Runner Atomicity & Locking (`backend/scripts/migrate.js`):**
  - Acquires session-level PostgreSQL advisory lock (`pg_advisory_lock(7249103)`) before reading/applying migrations and releases it in `finally`.
  - Wraps each unrecorded migration SQL execution and `INSERT INTO public.schema_migrations` in a single `BEGIN` / `COMMIT` transaction (`ROLLBACK` on error). — **PASS**
- **Test Data Cleanliness:**
  - `SELECT COUNT(*) FROM public.users` = `0`, `SELECT COUNT(*) FROM public.glucose_readings` = `0` — **PASS** (zero persistent test records remain)
- **Aggregate SQL Verification (Test 23):**
  - Empty dataset: `highest = null`, `lowest = null`, `average = null`, `count = 0` — **PASS**
  - Fictional readings (`[95, 142, 131]`): `highest = 142`, `lowest = 95`, `average = 122.7`, `count = 3` — **PASS**

---

## 5. Actual Test Counts, Lint, Build & Live Endpoint Results

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Backend Unit Tests | `cd backend; npm test` | **PASS** | 11/11 tests passed |
| Backend DB Integration Tests | `cd backend; $env:RUN_DB_INTEGRATION_TESTS='true'; npm run test:db` | **PASS** | 22/22 subtests passed (covering all 23 scenarios, rolled back cleanly) |
| Backend ESLint | `cd backend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend ESLint | `cd frontend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend Production Build | `cd frontend; npm run build` | **PASS** | Built 103 modules to `frontend/dist/` |
| Live `GET /health` | `Invoke-RestMethod http://localhost:5000/health` | **PASS** | `200 OK` (`status: ok`) |
| Live `GET /health/ready` | `Invoke-RestMethod http://localhost:5000/health/ready` | **PASS** | `200 OK` (`status: ready`, `connected: true`) |
| Live `GET /api/health` | `Invoke-RestMethod http://localhost:5000/api/health` | **PASS** | `200 OK` (`connected: true`) |
| Frontend Proxy `GET /api/health` | `Invoke-RestMethod http://localhost:5173/api/health` | **PASS** | `200 OK` (`connected: true`) |
| Git Secret & Diff Checks | `git check-ignore -v backend/.env`, `git diff --check` | **PASS** | `backend/.env` ignored; 0 whitespace issues |

---

## 6. Dependency Audit Results

| Scope | Command | Result | Findings |
| :--- | :--- | :--- | :--- |
| Backend Production | `cd backend; npm audit --omit=dev` | **PASS** | 0 vulnerabilities |
| Backend All (incl. Dev) | `cd backend; npm audit` | **INFO** | 2 moderate vulnerabilities in `minimatch` (`7.0.0 - 11.0.7`) via `nodemon` (devDependency only; `npm audit fix --force` not run) |
| Frontend Production | `cd frontend; npm audit --omit=dev` | **PASS** | 0 vulnerabilities |
| Frontend All (incl. Dev) | `cd frontend; npm audit` | **PASS** | 0 vulnerabilities |

---

## 7. Phase 1 Improvements Addressed

- Added `APP_TIMEZONE=Asia/Kolkata` to `backend/.env.example` and `backend/src/config/env.js` validation.
- Inspected certificate files across the repository: confirmed only `backend/certs/prod-ca-2021.crt` exists (no duplicate frontend CA certificate present).
- Verified `backend/.env.example` and `frontend/.env.example` contain all required variables without real secrets.

---

## 8. Git Commits

Phase 2 local commits on `main` (not pushed to GitHub):
- `60c837d` — `feat(database): add users and glucose readings schema`
- `9006837` — `feat(database): add migration runner and integration tests`
- `cc33aa7` — `docs: document database schema and Phase 2 verification`
- *(Phase 2 finalization update committed immediately after this edit)*

---

## 9. Assumptions, Limitations & Blockers

- `APP_TIMEZONE` is fixed to `Asia/Kolkata` for all date boundary checks.
- Database integration tests require `RUN_DB_INTEGRATION_TESTS=true` opt-in so standard unit test runs remain isolated from live database access.
- PostgreSQL `INTEGER` rounds certain numeric casts; Phase 4 API validation must explicitly reject fractional values.

---

## 10. Phase 2 Completion Checklist

- [x] `001_initial_schema.sql` created with `users`, `glucose_readings`, constraints, triggers, and RLS
- [x] `migrate.js` created and applied cleanly & idempotently to Supabase PostgreSQL
- [x] 22/22 database integration subtests (23 scenarios) passing with full transaction rollback
- [x] 11/11 unit tests, backend/frontend ESLint, and Vite build passing
- [x] Live health endpoints and Vite proxy verified
- [x] Dependency audits documented (0 prod vulnerabilities)
- [x] `docs/DATABASE_SCHEMA.md`, `docs/PHASE_2_DATABASE_REPORT.md`, and `README.md` updated
- [x] Phase 3 demo seed script planned in `docs/DATABASE_SCHEMA.md`
