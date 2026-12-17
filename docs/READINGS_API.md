# GluSync — Glucose Readings API Documentation

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 4 — Authenticated Glucose Reading CRUD & Ownership Enforcement  

> **Disclaimer:** GluSync is a hiring-assignment demonstration application, not a clinically validated medical system. It does not provide medical interpretations or recommendations based on glucose values.

---

## 1. Architecture & Request Flow

```mermaid
sequenceDiagram
    participant C as Client (React)
    participant A as Auth Middleware (HS256 JWT)
    participant V as Zod Validator
    participant S as Reading Service
    participant DB as Supabase PostgreSQL

    C->>A: /api/readings (Authorization: Bearer <jwt>)
    A->>A: Verify HS256, iss, aud, exp, UUID sub -> req.user.id
    A->>V: Validate params / query / strict body
    V->>S: Execute ownership-scoped operation
    S->>DB: Parameterized SQL (WHERE user_id = $1)
    DB-->>S: Row(s) or SQLSTATE (23505 / 23514 / 23503)
    S-->>C: JSON response (Cache-Control: no-store)
```

All `/api/readings` endpoints require a valid `Authorization: Bearer <token>` header and return `Cache-Control: no-store`.

---

## 2. Permitted Time Slots & Request Fields

| Internal Identifier (`time_slot`) | Display Label |
| :--- | :--- |
| `morning_fasting` | Morning (fasting) |
| `after_breakfast` | After breakfast |
| `after_lunch` | After lunch |
| `after_dinner` | After dinner |

**Request Fields:**
- `reading_date` (`YYYY-MM-DD` calendar date in `Asia/Kolkata`, not in the future)
- `time_slot` (one of the 4 permitted identifiers above)
- `glucose_value` (JSON integer between `40` and `600` mg/dl inclusive)

---

## 3. Validation Rules & Exact Error Messages

- Missing, `null`, or empty `glucose_value`: `"Please enter a glucose value."` (`400`)
- Non-number, string, boolean, fractional number, `< 40`, or `> 600`: `"Value must be between 40 and 600 mg/dl."` (`400`)
- Future `reading_date` (compared to `Asia/Kolkata` today): `"Date cannot be in the future."` (`400`)
- Full daily capacity (4 readings already exist for `user_id` + `reading_date`): `"You can add only 4 readings per day."` (`409`)
- Duplicate slot on the same date (when `< 4` readings exist): `"You already have a Morning (fasting) reading for this date."` / `"You already have an After breakfast reading for this date."` / `"You already have an After lunch reading for this date."` / `"You already have an After dinner reading for this date."` (`409`)
- Nonexistent or non-owned reading ID: `"Reading not found."` (`404`)

### Error Precedence
1. If the target day already has 4 readings, `POST /api/readings` (or `PATCH` moving to that day) returns `409` `"You can add only 4 readings per day."`.
2. Otherwise, if the target slot already exists on that day, it returns `409` with the slot-specific duplicate message.

---

## 4. API Endpoints

### `POST /api/readings`
Creates a reading for the authenticated user (`req.user.id`).
- **Response (`201`):**
  ```json
  {
    "success": true,
    "message": "Reading added successfully.",
    "reading": {
      "id": "uuid",
      "reading_date": "2026-12-17",
      "time_slot": "morning_fasting",
      "glucose_value": 110,
      "created_at": "2026-12-17T06:00:00.000Z",
      "updated_at": "2026-12-17T06:00:00.000Z"
    }
  }
  ```

### `GET /api/readings` and `GET /api/readings?date=YYYY-MM-DD`
Lists all readings owned by `req.user.id`, ordered by `reading_date DESC`, chronological slot order, `id`.
- **Response (`200`):** `{ "success": true, "readings": [ ... ] }` (empty array `[]` when none exist).

### `GET /api/readings/:id`
Retrieves a single reading owned by `req.user.id`.
- **Response (`200`):** `{ "success": true, "reading": { ... } }`
- **Response (`404`):** `{ "success": false, "error": "Reading not found.", "message": "Reading not found." }`

### `PATCH /api/readings/:id`
Partially updates `reading_date`, `time_slot`, and/or `glucose_value` inside a transaction with `SELECT ... FOR UPDATE` row-level locking.
- **Response (`200`):** `{ "success": true, "message": "Reading updated successfully.", "reading": { ... } }`

### `DELETE /api/readings/:id`
Deletes an owned reading (`WHERE id = $1 AND user_id = $2`).
- **Response (`204`):** Empty body.

---

## 5. Concurrency, Constraint Handling & IDOR Prevention

- **PostgreSQL Authoritative Protection:** `UNIQUE (user_id, reading_date, time_slot)` (`readings_unique_daily_slot`) prevents concurrent race conditions from inserting duplicate slots or exceeding 4 readings/day. SQLSTATE `23505` is caught and translated into `409` after re-querying the target date.
- **Trigger & Check Mapping:** `23514` (`readings_no_future_date`, `readings_valid_glucose`, `readings_valid_slot`) maps to `400`; `23503` (`readings_user_fk`) maps to `401`.
- **IDOR Prevention:** Every `SELECT`, `UPDATE`, and `DELETE` filters by `user_id = req.user.id`, returning identical `404` `"Reading not found."` for both missing and non-owned IDs. Client-supplied `user_id`, `id`, `created_at`, and `updated_at` are rejected with `400`.

---

## 6. Example PowerShell Commands

```powershell
$headers = @{ Authorization = "Bearer $token"; "Content-Type" = "application/json" }
Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/readings" -Headers $headers -Body '{"reading_date":"2026-12-17","time_slot":"morning_fasting","glucose_value":110}'
Invoke-RestMethod -Method Get -Uri "http://localhost:5000/api/readings?date=2026-12-17" -Headers $headers
```

---

## 7. Known Limitations

- Pagination, daily/monthly aggregate reports, and frontend reading UI forms are deferred to Phases 5 and 6.
