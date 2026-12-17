# GluSync — Reports API Documentation

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 5 — Authenticated Daily, Month-to-Date, and Previous-Month Reports  

> **Disclaimer:** GluSync is a hiring-assignment demonstration application, not a clinically validated medical system. It does not provide medical interpretations, diagnoses, or recommendations.

---

## 1. Architecture & Request Flow

```mermaid
sequenceDiagram
    participant C as Client (React)
    participant A as Auth Middleware (HS256 JWT)
    participant V as Zod Query Validator
    participant S as Report Service
    participant DB as Supabase PostgreSQL

    C->>A: GET /api/reports/{type}?date=YYYY-MM-DD
    A->>A: Verify HS256 JWT -> req.user.id
    A->>V: Validate optional date (IST <= today)
    V->>S: Compute inclusive calendar range (Asia/Kolkata)
    S->>DB: Parameterized aggregate SQL (WHERE user_id = $1)
    DB-->>S: MAX, MIN, ROUND(AVG, 1), COUNT (+ JSONB_AGG for daily)
    S-->>C: 200 JSON (Cache-Control: no-store)
```

All `/api/reports/*` endpoints require `Authorization: Bearer <token>` and return `Cache-Control: no-store`.

---

## 2. Endpoints & Query Parameters

- `GET /api/reports/daily?date=YYYY-MM-DD`
- `GET /api/reports/month-to-date?date=YYYY-MM-DD`
- `GET /api/reports/previous-month?date=YYYY-MM-DD`

**Query Parameters:**
- `date` (optional): Exact `YYYY-MM-DD` Gregorian calendar date, not in the future relative to `Asia/Kolkata`. Defaults to today's `Asia/Kolkata` date when omitted. Empty strings, arrays/repeated `?date=`, unknown parameters (including `user_id`), and invalid dates return `400`.

---

## 3. Calendar Range & Timezone Behavior (`Asia/Kolkata`)

For selected date `D`:
- **Daily (`daily`):** `startDate = D`, `endDate = D`
- **Month-to-Date (`month-to-date`):** `startDate = YYYY-MM-01`, `endDate = D`
- **Previous Calendar Month (`previous-month`):** Full preceding calendar month (e.g., `2026-10-15` → `2026-09-01` to `2026-09-30`; `2026-01-15` → `2025-12-01` to `2025-12-31`; `2024-03-15` → `2024-02-01` to `2024-02-29`). Never uses a rolling 30-day window.

---

## 4. PostgreSQL Aggregation, Rounding & Snapshot Consistency

- Uses `MAX(glucose_value)`, `MIN(glucose_value)`, `ROUND(AVG(glucose_value), 1)`, and `COUNT(*)` over all matching readings (weighted by reading count, not unweighted daily averages).
- `daily` executes a single `WITH daily_readings AS (...)` CTE + `COALESCE(JSONB_AGG(... ORDER BY slot), '[]'::jsonb)` so summary statistics and `readings` reflect the exact same database snapshot.
- `readings_unique_daily_slot` (`UNIQUE (user_id, reading_date, time_slot)`) serves `WHERE user_id = $1 AND reading_date BETWEEN $2::date AND $3::date` without redundant indexes.

---

## 5. Response Contract & Empty Dataset Handling

### Non-Empty Daily Report (`200`)
```json
{
  "success": true,
  "reportType": "daily",
  "selectedDate": "2026-10-15",
  "period": { "startDate": "2026-10-15", "endDate": "2026-10-15" },
  "summary": { "highest": 150, "lowest": 100, "average": 125, "count": 4 },
  "readings": [
    { "id": "uuid", "reading_date": "2026-10-15", "time_slot": "morning_fasting", "glucose_value": 100 }
  ]
}
```

### Empty Report (`200`)
```json
{
  "success": true,
  "reportType": "month-to-date",
  "selectedDate": "2026-10-15",
  "period": { "startDate": "2026-10-01", "endDate": "2026-10-15" },
  "summary": { "highest": null, "lowest": null, "average": null, "count": 0 },
  "message": "No readings available for this period."
}
```
*(Daily empty reports additionally include `"readings": []`.)*

---

## 6. Frontend Integration Requirements (Phase 6)

- Send `Authorization: Bearer <token>` and optional `?date=YYYY-MM-DD`.
- Consume `reportType` (`daily`, `month-to-date`, `previous-month`), `period.startDate`, `period.endDate`, `summary.highest`, `summary.lowest`, `summary.average`, `summary.count`, `readings` (daily only), `message` (empty state), and `{ success: false, message }` for errors.
- Format non-null `summary.average` to **1 decimal place** (e.g., `average.toFixed(1)`), render `null` statistics as `—`, render `count: 0` when empty, render all 4 permitted daily slots distinguishing missing slots from recorded values, refresh reports after CRUD mutations, and never display medical interpretations.

---

## 7. Example PowerShell Commands

```powershell
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Uri "http://localhost:5000/api/reports/daily?date=2026-12-17" -Headers $headers
Invoke-RestMethod -Uri "http://localhost:5000/api/reports/month-to-date?date=2026-12-17" -Headers $headers
Invoke-RestMethod -Uri "http://localhost:5000/api/reports/previous-month?date=2026-12-17" -Headers $headers
```

---

## 8. Known Limitations

- Charting endpoints, pagination, and React UI report components are deferred to Phase 6.
