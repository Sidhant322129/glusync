# GluSync — Phase 5 Reports API Verification Report

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 5 — Authenticated Daily, Month-to-Date, and Previous-Month Reports  
**Date:** December 17, 2026  

> **Disclaimer:** GluSync is a hiring-assignment demonstration application, not a clinically validated medical system.

---

## 1. Implementation Summary

Phase 5 implements `GET /api/reports/daily`, `GET /api/reports/month-to-date`, and `GET /api/reports/previous-month` using strict Zod query validation, `Asia/Kolkata` calendar range arithmetic, PostgreSQL aggregate functions (`MAX`, `MIN`, `ROUND(AVG(...), 1)`, `COUNT`), CTE + `JSONB_AGG` daily snapshot consistency, `Cache-Control: no-store`, and SQL-level ownership enforcement (`WHERE user_id = $1`).

---

## 2. Files Created & Modified

- **Created:**
  - `backend/src/schemas/report.schema.js` — `REPORT_TYPES`, `EMPTY_REPORT_MESSAGE`, and `createReportQuerySchema`.
  - `backend/src/services/report.service.js` — `createReportService` (`getDailyReport`, `getMonthToDateReport`, `getPreviousMonthReport`).
  - `backend/src/controllers/report.controller.js` — HTTP handlers for `/api/reports/*`.
  - `backend/src/routes/report.routes.js` — Authenticated router with `Cache-Control: no-store`.
  - `backend/tests/reports.test.js` — Isolated unit & Supertest API tests.
  - `backend/tests/reports.integration.test.js` — Live Supabase PostgreSQL integration, weighted average, rounding, CRUD-to-report, and snapshot consistency tests.
  - `docs/REPORTS_API.md` & `docs/PHASE_5_REPORTS_REPORT.md`.
- **Modified:**
  - `backend/src/utils/date.js` — Added injectable clock (`now`), 1900–9999 year bounds, and `getReportDateRange()`.
  - `backend/src/app.js` — Mounted `/api/reports`.
  - `backend/package.json` — Added `reports.test.js` to `test` and `reports.integration.test.js` to `test:db`.
  - `README.md` — Documented report endpoints, calendar/rounding behavior, and test commands.

---

## 3. Automated Test, Lint & Build Results

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Backend Unit & API Tests | `cd backend; npm test` | **PASS** | 31/31 tests passed across 4 suites (`health`, `auth`, `readings`, `reports`) |
| Backend Live DB Integration Tests | `cd backend; $env:RUN_DB_INTEGRATION_TESTS='true'; npm run test:db` | **PASS** | 28/28 subtests passed across 3 suites (`database`, `readings`, `reports`) |
| Backend ESLint | `cd backend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend ESLint | `cd frontend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend Production Build | `cd frontend; npm run build` | **PASS** | Built 103 modules to `frontend/dist/` |

---

## 4. Expected vs. Actual Aggregate & Calendar Verification (Live PostgreSQL)

- **Daily (`2026-10-15`, User A):** Expected `150 / 100 / 125 / 4` → Actual `{"highest":150,"lowest":100,"average":125,"count":4}` with 4 slots in chronological order — **PASS**
- **Month-to-Date (`2026-10-15`, User A):** Expected `150 / 90 / 120 / 6` (excluding Oct 16 & Sept) → Actual `{"highest":150,"lowest":90,"average":120,"count":6}` — **PASS**
- **Previous Month (`2026-10-15`, User A):** Expected `2026-09-01..2026-09-30`, `160 / 80 / 120 / 3` → Actual `{"highest":160,"lowest":80,"average":120,"count":3}` — **PASS**
- **Weighted Average (`100` on day 1; `200, 200, 200` on day 2):** Actual `175` (overall weighted mean, not unweighted `150`) — **PASS**
- **Rounding (`100, 120, 150` and `100, 100, 100, 101`):** Actual `123.3` and `100.3` — **PASS**
- **Empty Dataset:** `200 OK`, `{"highest":null,"lowest":null,"average":null,"count":0}`, `"No readings available for this period."`, `readings: []` — **PASS**
- **Two-User Ownership Isolation & CRUD-to-Report & Snapshot Consistency:** All passed against live Supabase PostgreSQL.

---

## 5. Query Execution Plan & Index Observations

Executed `EXPLAIN (ANALYZE, BUFFERS)` on `demo@example.com` (`2026-12-01` to `2026-12-17`):
- **Plan:** `Aggregate` → `Seq Scan on glucose_readings` (`actual time=0.023..0.026 ms`, `Execution Time: 0.075 ms`, `Buffers: shared hit=1`).
- **Observation:** PostgreSQL selects a sequential scan on the 27-row table because reading a single heap page is cheaper than an index lookup; `readings_unique_daily_slot` (`UNIQUE (user_id, reading_date, time_slot)`) remains available for index scans as user data scales. No redundant indexes added.

---

## 6. Remaining Phase 2–4 Checks, Audits, Secret Scan & Cleanup

- **Content-Based Secret Scan (`git ls-files`, 53 tracked files):** **PASS** — 0 real credentials found (only synthetic test error strings `postgres://secret:pass@...` and `postgresql://postgres:supersecret@...` in unit test fixtures).
- **Dependency Audits:** Backend & Frontend `npm audit --omit=dev` → **0** vulnerabilities. Backend `npm audit` retains 2 moderate dev-only `minimatch` advisories via `nodemon` (no `--force` upgrade).
- **Migration Repeat-Run (`npm run db:migrate`):** **PASS** (`Skipping already applied migration: 001_initial_schema.sql`).
- **Test Data Cleanup & Demo Preservation:** Verified `public.users` contains only `demo@example.com` with `27` readings (`0` temporary test users/readings remaining).

---

## 7. Git Commits

Phase 5 local commits on `main` (not pushed to GitHub):
- `eea708d` — `feat(reports): add report validation and calendar range utilities`
- `171afff` — `feat(reports): implement authenticated PostgreSQL aggregate reports`
- `050605b` — `test(reports): verify calendar boundaries, aggregation and ownership`
- *(Documentation commit created immediately after this edit)*

---

## 8. Assumptions, Limitations & Blockers

- GluSync is a hiring-assignment demonstration, not a clinically validated medical system.
- Frontend report UI components are deferred to Phase 6.

---

## 9. Phase 5 Completion Checklist

- [x] `GET /api/reports/daily`, `/api/reports/month-to-date`, `/api/reports/previous-month` implemented
- [x] Inclusive calendar ranges (`Asia/Kolkata`), leap years, and Jan→Dec transitions verified
- [x] PostgreSQL `MAX`, `MIN`, `ROUND(AVG(...), 1)`, `COUNT`, and daily CTE `JSONB_AGG` snapshot consistency verified
- [x] 31/31 unit/API tests and 28/28 live DB integration subtests passing
- [x] `EXPLAIN (ANALYZE, BUFFERS)`, content-based secret scan, and demo data preservation verified
- [x] `docs/REPORTS_API.md`, `docs/PHASE_5_REPORTS_REPORT.md`, and `README.md` updated
