# GluSync — Database Schema Documentation

**Application:** GluSync (*Stay in sync with your health.*)  
**Schema:** `public` (Supabase PostgreSQL)  
**Application Timezone:** `Asia/Kolkata` (IST, UTC+05:30)  

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ glucose_readings : "owns (ON DELETE CASCADE)"
    users {
        uuid id PK "DEFAULT gen_random_uuid()"
        varchar(100) name "NOT NULL, non-blank"
        varchar(254) email UK "NOT NULL, lowercase trimmed"
        text password_hash "NOT NULL (bcrypt)"
        timestamptz created_at "NOT NULL, DEFAULT NOW()"
        timestamptz updated_at "NOT NULL, DEFAULT NOW()"
    }
    glucose_readings {
        uuid id PK "DEFAULT gen_random_uuid()"
        uuid user_id FK "NOT NULL -> users(id)"
        date reading_date "NOT NULL, <= IST today"
        varchar(30) time_slot "NOT NULL, 4 permitted slots"
        integer glucose_value "NOT NULL, 40..600 mg/dl"
        timestamptz created_at "NOT NULL, DEFAULT NOW()"
        timestamptz updated_at "NOT NULL, DEFAULT NOW()"
    }
    schema_migrations {
        varchar(255) version PK
        timestamptz applied_at "NOT NULL, DEFAULT NOW()"
    }
```

---

## 2. Table Definitions & Data Types

### `public.users`
| Column | Type | Nullable | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | Primary key |
| `name` | `VARCHAR(100)` | NO | — | Must be non-blank (`char_length(btrim(name)) > 0`) |
| `email` | `VARCHAR(254)` | NO | — | Unique, normalized lowercase & trimmed |
| `password_hash` | `TEXT` | NO | — | Bcrypt hash (never plaintext) |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | Maintained by `trg_users_updated_at` |

### `public.glucose_readings`
| Column | Type | Nullable | Default | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | NO | `gen_random_uuid()` | Primary key |
| `user_id` | `UUID` | NO | — | Foreign key to `public.users(id)` (`ON DELETE CASCADE`) |
| `reading_date` | `DATE` | NO | — | Calendar date in `Asia/Kolkata`, not in the future |
| `time_slot` | `VARCHAR(30)` | NO | — | `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner` |
| `glucose_value` | `INTEGER` | NO | — | Whole number in mg/dl (`40..600` inclusive) |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | Creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | Maintained by `trg_glucose_readings_updated_at` |

> **Important Note on `INTEGER` & Fractional Inputs:** PostgreSQL `INTEGER` columns can implicitly round certain numeric literals or casts. Phase 4 API validation must explicitly reject fractional numbers (e.g., `Number.isInteger(value)`) before executing parameterized SQL.

---

## 3. Relationships & Constraints

### Relationships
- One-to-Many: `public.users (1)` → `public.glucose_readings (0..N)` via `readings_user_fk` with `ON DELETE CASCADE`. Deleting a user automatically deletes all of their readings.

### Named Constraints
- `users_pkey`: Primary key on `users(id)`
- `users_email_unique`: `UNIQUE (email)`
- `users_name_not_empty`: `CHECK (char_length(btrim(name)) > 0)`
- `users_email_normalized`: `CHECK (email = lower(btrim(email)) AND char_length(email) > 0)`
- `glucose_readings_pkey`: Primary key on `glucose_readings(id)`
- `readings_user_fk`: `FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE`
- `readings_valid_glucose`: `CHECK (glucose_value BETWEEN 40 AND 600)`
- `readings_valid_slot`: `CHECK (time_slot IN ('morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'))`
- `readings_unique_daily_slot`: `UNIQUE (user_id, reading_date, time_slot)`

### Guaranteeing Maximum 4 Readings Per User Per Day (Including Concurrency)
The combination of `readings_valid_slot` (restricting `time_slot` to exactly 4 permitted values) and `readings_unique_daily_slot` (`UNIQUE (user_id, reading_date, time_slot)`) mathematically bounds each `(user_id, reading_date)` pair to at most 4 rows—one per permitted slot. Because `UNIQUE` constraints are enforced atomically by PostgreSQL's B-tree index locking, concurrent `INSERT` requests for the same `(user_id, reading_date, time_slot)` cannot race past the limit; the second transaction will fail with SQLSTATE `23505`.

---

## 4. Indexes

| Table | Index Name | Columns | Purpose |
| :--- | :--- | :--- | :--- |
| `users` | `users_pkey` | `(id)` | Primary key lookup |
| `users` | `users_email_unique` | `(email)` | Login lookup & duplicate email prevention |
| `glucose_readings` | `glucose_readings_pkey` | `(id)` | Primary key lookup |
| `glucose_readings` | `readings_unique_daily_slot` | `(user_id, reading_date, time_slot)` | Enforces uniqueness and serves user-specific daily (`user_id, reading_date`) and date-range (`user_id, reading_date BETWEEN ...`) report queries via leftmost prefix |
| `schema_migrations` | `schema_migrations_pkey` | `(version)` | Tracks applied SQL migrations |

No redundant indexes are added because `(user_id, reading_date, time_slot)` already covers all user-scoped daily and monthly report queries.

---

## 5. Trigger Behavior & Timezone Assumption

- **Fixed Timezone (`Asia/Kolkata`):** `APP_TIMEZONE=Asia/Kolkata` is validated in `backend/src/config/env.js`, matching the database trigger so backend validation and PostgreSQL never diverge.
- **`trg_readings_no_future_date` (`BEFORE INSERT OR UPDATE` on `glucose_readings`):** Calls `public.prevent_future_reading_date()`, which compares `NEW.reading_date` against `(NOW() AT TIME ZONE 'Asia/Kolkata')::date`. Any future date raises SQLSTATE `23514` with constraint name `readings_no_future_date`.
- **`trg_users_updated_at` & `trg_glucose_readings_updated_at` (`BEFORE UPDATE`):** Call `public.set_updated_at()` to set `NEW.updated_at := NOW()`.

---

## 6. RLS & Backend Ownership Security Model

- Row-Level Security (`ENABLE ROW LEVEL SECURITY`) is enabled on both `public.users` and `public.glucose_readings`.
- Direct table privileges are revoked from `PUBLIC`, `anon`, and `authenticated`, and no permissive public RLS policies exist.
- GluSync uses custom Express JWT authentication (to be implemented in Phase 3), not Supabase Auth. Because privileged `pg` connections (such as the backend database role) can bypass RLS, **all future API queries must explicitly filter and enforce ownership using `WHERE user_id = $1` with the authenticated JWT user ID** and parameterized SQL.

---

## 7. Migration Instructions

### Automated Runner (Recommended)
```powershell
cd backend
npm run db:migrate
```
`backend/scripts/migrate.js` acquires a PostgreSQL advisory lock, creates `public.schema_migrations` if missing, inspects existing tables before running `001_initial_schema.sql`, and applies each unapplied migration atomically.

### Manual Setup (Supabase SQL Editor)
1. Open the Supabase SQL Editor and run the full contents of `backend/database/migrations/001_initial_schema.sql`.
2. Record the migration in `public.schema_migrations` so automated runs stay synchronized:
   ```sql
   CREATE TABLE IF NOT EXISTS public.schema_migrations (
     version VARCHAR(255) PRIMARY KEY,
     applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   );
   INSERT INTO public.schema_migrations (version)
   VALUES ('001_initial_schema.sql')
   ON CONFLICT (version) DO NOTHING;
   ```

---

## 8. Support for Required Reports

- **Daily Report:** Queries `WHERE user_id = $1 AND reading_date = $2` (using `readings_unique_daily_slot` prefix), returning individual readings with `time_slot` and `glucose_value`, plus `MAX(glucose_value)`, `MIN(glucose_value)`, `ROUND(AVG(glucose_value), 1)`, and `COUNT(*)`.
- **Month-to-Date & Previous Calendar Month Reports:** Query `WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3` using `Asia/Kolkata` month boundaries, computing the same four aggregates efficiently via the `(user_id, reading_date, time_slot)` index.

---

## 9. Phase 3 Demo Seed Plan

When bcrypt authentication is implemented in Phase 3, add an idempotent demo seed script (e.g., `backend/scripts/seed.js` / `npm run db:seed`) that creates a documented demo account using `bcryptjs` password hashing and populates realistic multi-month `glucose_readings` in `Asia/Kolkata` (daily, month-to-date, and previous calendar month) for evaluator testing.
