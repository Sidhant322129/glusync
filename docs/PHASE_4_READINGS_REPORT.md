# GluSync — Phase 4 Glucose Readings API Report

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 4 — Authenticated Glucose Reading CRUD, Ownership & Concurrency  
**Date:** December 17, 2026  

> **Disclaimer:** GluSync is a hiring-assignment demonstration application, not a clinically validated medical system.

---

## 1. Implementation Summary

Phase 4 implements the five authenticated `/api/readings` endpoints (`POST`, `GET` list/filter, `GET /:id`, `PATCH /:id`, `DELETE /:id`) with strict Zod validation, `Asia/Kolkata` calendar date enforcement, deterministic duplicate-slot and 4-per-day conflict precedence, `FOR UPDATE` transactional partial updates, `Cache-Control: no-store`, and SQL-level ownership enforcement (`WHERE user_id = $1`).

---

## 2. Files Created & Modified

- **Created:**
  - `backend/src/utils/errors.js` — Shared `AppError` class.
  - `backend/src/utils/date.js` — `getTodayInTimezone`, `isValidCalendarDate`, and `isFutureDate` (`Asia/Kolkata`).
  - `backend/src/schemas/reading.schema.js` — Strict Zod schemas (`createReadingSchema`, `updateReadingSchema`, `readingIdParamSchema`, `listReadingsQuerySchema`) and `TIME_SLOT_LABELS`.
  - `backend/src/services/reading.service.js` — Ownership-scoped CRUD, `FOR UPDATE` transactional `PATCH`, and PostgreSQL error translation (`23505`, `23514`, `23503`, `23502`).
  - `backend/src/controllers/reading.controller.js` — HTTP handlers for `/api/readings`.
  - `backend/src/routes/reading.routes.js` — Authenticated router with `Cache-Control: no-store`.
  - `backend/tests/readings.test.js` — Unit & Supertest API tests (isolated from live DB).
  - `backend/tests/readings.integration.test.js` — Opt-in live Supabase CRUD, two-user isolation, and concurrency tests.
  - `docs/READINGS_API.md` & `docs/PHASE_4_READINGS_REPORT.md`.
- **Modified:**
  - `backend/src/middleware/validate.middleware.js` — Added `validateParams`, `validateQuery`, and `{ success: false, error, message, details }` format.
  - `backend/src/services/auth.service.js` — Reused shared `AppError`.
  - `backend/src/app.js` — Mounted `/api/readings` and standardized `{ success: false, error, message }` error responses.
  - `backend/package.json` — Updated `test` and `test:db` scripts.
  - `README.md` — Documented `/api/readings` endpoints, validation rules, and test commands.

---

## 3. Exact API Contract & Assignment Compliance

- `POST /api/readings` → `201` `{ success: true, message: "Reading added successfully.", reading }`
- `GET /api/readings` & `GET /api/readings?date=YYYY-MM-DD` → `200` `{ success: true, readings }`
- `GET /api/readings/:id` → `200` `{ success: true, reading }` or `404` `"Reading not found."`
- `PATCH /api/readings/:id` → `200` `{ success: true, message: "Reading updated successfully.", reading }`
- `DELETE /api/readings/:id` → `204` (empty body)
- All 5 Kenpath validation rules and exact error messages implemented; fractional glucose values explicitly rejected before SQL execution; no medical interpretations provided.

---

## 4. Automated Test, Lint & Build Results

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Backend Unit & API Tests | `cd backend; npm test` | **PASS** | 26/26 tests passed (9 auth + 11 health + 6 reading suites) |
| Backend DB & Concurrency Tests | `cd backend; $env:RUN_DB_INTEGRATION_TESTS='true'; npm run test:db` | **PASS** | 25/25 subtests passed (23 schema + 2 live CRUD/ownership/concurrency suites) |
| Backend ESLint | `cd backend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend ESLint | `cd frontend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend Production Build | `cd frontend; npm run build` | **PASS** | Built 103 modules to `frontend/dist/` |

---

## 5. Live Endpoint, Two-User Isolation & Concurrency Verification

- **Two-User Ownership Isolation (`readings.integration.test.js`):** Verified against live Supabase PostgreSQL that User A cannot read, update, or delete User B's reading (`404` `"Reading not found."`), cannot assign `user_id` to User B (`400`), and User B's reading remains intact.
- **Concurrent Request Verification (`readings.integration.test.js`):**
  1. Two simultaneous `POST` creates for the same user/date/slot → `[201, 409]` (0 duplicates).
  2. Concurrent attempts to fill the 4th daily slot → `[201, 409]` (`COUNT(*) = 4`).
  3. Concurrent `PATCH` updates targeting the same slot → `[200, 409]`.
  4. Concurrent `PATCH` updates to different fields (`glucose_value` vs `time_slot`) → both `200`, neither field overwritten (`FOR UPDATE` row lock).

---

## 6. Remaining Phase 3 Checks & Resolutions

- **Database Permissions:** Queried `has_table_privilege` for `PUBLIC`, `anon`, and `authenticated` across `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, and `TRIGGER` on `public.users`, `public.glucose_readings`, and `public.schema_migrations` → `GRANTED_PRIVS: []` (all revoked). No new migration needed.
- **Git History Secret Inspection:** `git log --all --stat --full-history -- "*.env" "*secret*"` and `git ls-files "*.env"` returned empty (no `.env` or secret files ever tracked).
- **Dev Dependency Advisories:** `npm audit fix --dry-run` confirmed `nodemon >= 3.1.12` still depends on `minimatch 7.0.0 - 11.0.7` (2 moderate dev-only advisories); no `--force` upgrade performed. Production audits (`npm audit --omit=dev`) report **0** vulnerabilities for both backend and frontend.

---

## 7. Test Data Cleanup & Demo Data Preservation

- Isolated test users in `readings.integration.test.js` are deleted in `after()` (`DELETE FROM public.users WHERE email = ANY($1)` with `ON DELETE CASCADE`).
- Verified `demo@example.com` and its 27 sample readings remain intact.

---

## 8. Git Commits

Phase 4 local commits on `main` (not pushed to GitHub):
- `aa990fd` — `feat(readings): add glucose reading validation and date utilities`
- `a15ca7a` — `feat(readings): implement authenticated CRUD, ownership, and error handling`
- `d509ed5` — `test(readings): verify validation, ownership and concurrent conflicts`
- *(Documentation commit created immediately after this edit)*

---

## 9. Assumptions, Limitations & Blockers

- GluSync is a hiring-assignment demonstration, not a clinically validated medical system.
- Daily, month-to-date, and previous-month reports, pagination, and frontend reading UI are deferred to Phases 5 and 6.

---

## 10. Phase 4 Completion Checklist

- [x] All five `/api/readings` CRUD endpoints implemented and verified
- [x] Strict Zod validation (integers `40..600`, IST dates, 4 permitted slots, `.strict()`)
- [x] Ownership enforced in every SQL `WHERE` clause + `404` for non-owned/missing IDs
- [x] Concurrent conflict & `FOR UPDATE` partial-update tests passing against live Supabase
- [x] 26/26 unit/API tests and 25/25 DB integration subtests passing
- [x] Outstanding Phase 3 permission, Git history, and audit checks completed
- [x] `docs/READINGS_API.md`, `docs/PHASE_4_READINGS_REPORT.md`, and `README.md` updated
