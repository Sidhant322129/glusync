# GluSync

**Stay in sync with your health.**

GluSync is an implementation of Kenpath Technologies' **Sweety – Blood Glucose Tracker** hiring assessment for the **Junior Full Stack Developer – JavaScript & AI** role.

---

## Project Overview

GluSync is a full-stack blood glucose tracking web application that helps users log up to four daily blood glucose readings across structured meal-time slots and review daily, month-to-date, and previous calendar month statistics. Built with a React 19 + Vite frontend, a Node.js + Express REST API, and Supabase PostgreSQL, the application enforces strict input validation, `Asia/Kolkata` calendar date rules, and user-level data isolation.

---

## Features

### Mandatory Assignment Features
- **User Registration & Login:** Register with name, email, and password; authenticate with email and password.
- **bcrypt Password Hashing:** Passwords hashed with native `bcrypt` (cost factor 12 by default); plaintext passwords are never stored or returned.
- **User-Specific Data Isolation:** JWT-authenticated endpoints scope all reading and report queries to `req.user.id`.
- **Glucose Reading CRUD:** Create, view, edit, and delete readings (`reading_date`, `time_slot`, `glucose_value` in mg/dL).
- **Four Daily Reading Slots:** `morning_fasting` (*Morning (fasting)*), `after_breakfast` (*After breakfast*), `after_lunch` (*After lunch*), and `after_dinner` (*After dinner*).
- **Reading Validation:** Enforces whole-number values (`40–600` mg/dL), one reading per slot per day, maximum four readings per day, and no future dates (`Asia/Kolkata`), returning clear assignment-specified error messages.
- **Daily Report:** Highest, lowest, average (rounded to 1 decimal place), reading count, and chronological slot list for the selected date.
- **Month-to-Date Report:** Aggregate statistics from the 1st of the selected date's calendar month through the selected date, inclusive.
- **Previous Calendar Month Report:** Aggregate statistics for the entire preceding calendar month (not a rolling 30-day period).
- **Friendly Empty States:** Clear empty-state UI and `200 OK` empty report payloads when no readings exist for a period.

### Additional Implemented Features
- **Google OAuth (`auth-code` flow):** Custom theme-aware **Continue with Google** button using `@react-oauth/google` (`useGoogleLogin`) and server-side `google-auth-library` verification.
- **Secure Google Account Linking & Unlinking:** Password re-verification modal (`POST /api/auth/google/link-password`) to link existing password accounts without overwriting `password_hash` or losing readings.
- **Connected Accounts Management:** Profile page section (`POST /DELETE /api/auth/google/link`) that prevents removing a user's only active sign-in method.
- **Light, Dark & System Themes:** Persistent theme switcher (`glusync_theme` in `localStorage`) with `prefers-color-scheme` synchronization.
- **Responsive Interface & Motion Animations:** Mobile navigation drawer, desktop/tablet sidebar, self-hosted `Inter Variable` typography, and `motion/react` animations respecting `prefers-reduced-motion`.
- **Try Demo:** One-click login on `/login` using the seeded fictional demo account.
- **Automated Security & Database Integration Tests:** Live PostgreSQL constraint, concurrency, RLS, and cross-account isolation tests.

---

## Technology Stack

- **Frontend:** React 19, Vite 6, React Router v7, Axios, Tailwind CSS v4, Vanilla CSS, Motion (`motion/react`), Inter Variable (`@fontsource-variable/inter`), Lucide React
- **Backend:** Node.js 22 LTS, Express 4 (ES modules), `pg` (`pg.Pool` with strict TLS), `bcrypt`, `jsonwebtoken`, `zod`, `google-auth-library`, `helmet`, `cors`, `express-rate-limit`
- **Database:** Supabase PostgreSQL (RLS enabled, role revocations, SQL constraints, triggers)
- **Testing & Quality:** `node:test`, Supertest, Vitest, React Testing Library, ESLint

---

## System Architecture

```mermaid
flowchart TD
    Client["React 19 + Vite Frontend<br/>(Axios, Motion, Light/Dark/System)"] -->|"/api/* (Bearer JWT)"| API["Express.js REST API<br/>(Helmet, CORS, Rate Limit)"]
    API --> MW["Auth & Zod Validation Middleware<br/>(HS256 JWT + Strict Schemas)"]
    MW --> Services["Service Layer<br/>(Auth, Readings, Reports)"]
    Services -->|"Parameterized SQL (TLS)"| DB[("Supabase PostgreSQL<br/>(users, glucose_readings, RLS)")]
    Services <-->|"Auth-Code Exchange &<br/>ID Token Verification"| Google["Google OAuth 2.0 /<br/>Identity Services"]
```

---

## Project Structure

```text
glusync/
├── backend/
│   ├── certs/                  # Public Supabase Root CA certificate
│   ├── database/migrations/    # 001_initial_schema.sql, 002_google_auth.sql
│   ├── scripts/                # migrate.js (advisory-locked), seed.js (demo data)
│   ├── src/
│   │   ├── config/             # env.js, db.js
│   │   ├── controllers/        # auth, health, reading, report controllers
│   │   ├── middleware/         # auth, rateLimit, validate
│   │   ├── routes/             # auth, health, reading, report routes
│   │   ├── schemas/            # Zod schemas
│   │   ├── services/           # auth, reading, report business logic & SQL
│   │   └── utils/              # date (IST), errors, googleAuth, jwt
│   ├── tests/                  # Unit/API tests & live DB/security integration tests
│   └── .env.example
├── frontend/
│   ├── public/                 # theme-init.js (anti-flash script)
│   ├── src/
│   │   ├── components/         # auth, common, motion, readings, reports
│   │   ├── context/            # AuthContext, NotificationContext, ThemeContext
│   │   ├── hooks/              # useAuth, useReadings, useReports, useTheme
│   │   ├── layouts/            # AuthLayout, AppLayout
│   │   ├── pages/              # Login, Register, Dashboard, Readings, Reports, Profile
│   │   ├── services/           # Axios client & API modules
│   │   ├── styles/             # globals.css, variables.css, components.css
│   │   └── utils/              # constants, date, errors, format, navigation, validation
│   ├── tests/                  # Vitest + React Testing Library suites
│   └── .env.example
├── design-system/              # MASTER.md design tokens
├── docs/                       # API specs, phase reports, submission checklist, demo guide
└── README.md
```

---

## Prerequisites

- **Node.js:** `22.x` LTS (ES modules)
- **npm:** `10.x` or later
- **Git:** `2.x`
- **Database:** Supabase PostgreSQL project (or PostgreSQL 15+ with Session Pooler / TLS)
- **Google Cloud OAuth (Optional):** Web Application OAuth 2.0 Client ID & Client Secret if enabling Google Sign-In

---

## Installation and Setup (Windows PowerShell)

1. **Clone the repository:**
   ```powershell
   git clone https://github.com/Sidhant322129/glusync.git
   cd glusync
   ```

2. **Install backend and frontend dependencies:**
   ```powershell
   cd backend
   npm install
   cd ..\frontend
   npm install
   cd ..
   ```

3. **Configure environment variables:**
   ```powershell
   Copy-Item backend\.env.example backend\.env
   Copy-Item frontend\.env.example frontend\.env
   ```
   Edit `backend\.env` with your Supabase `DATABASE_URL`, `DATABASE_SSL_CA_PATH=certs/prod-ca-2021.crt`, a 64-hex-character `JWT_SECRET` (generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), and optional `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. *(On macOS/Linux, use `cp` instead of `Copy-Item`.)*

4. **Run database migrations and seed the demo account:**
   ```powershell
   cd backend
   npm run db:migrate
   npm run db:seed
   cd ..
   ```

5. **Start the backend (port `5000`) and frontend (port `5173`) in separate terminals:**
   ```powershell
   # Terminal 1
   cd backend
   npm run dev

   # Terminal 2
   cd frontend
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

---

## Environment Variables

### Backend (`backend/.env.example`)
| Variable | Required | Example / Default | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `5000` | Express HTTP port |
| `NODE_ENV` | No | `development` | Runtime environment (`development`, `test`, `production`) |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated allowed CORS origins |
| `APP_TIMEZONE` | Yes | `Asia/Kolkata` | Fixed IST calendar timezone |
| `JWT_SECRET` | Yes | 64-hex random string | HS256 JWT signing secret (`>= 256` bits) |
| `JWT_EXPIRES_IN` | No | `1h` | Access JWT expiration |
| `BCRYPT_ROUNDS` | No | `12` | bcrypt cost factor (`10–14` non-test, `4–14` test) |
| `DATABASE_URL` | Yes | `postgresql://...` | Supabase PostgreSQL Session pooler URI |
| `DATABASE_SSL_CA_PATH` | No | `certs/prod-ca-2021.crt` | Path to Supabase Root CA for strict TLS |
| `GOOGLE_CLIENT_ID` | No | `...apps.googleusercontent.com` | Google OAuth Web Client ID |
| `GOOGLE_CLIENT_SECRET` | No | `GOCSPX-...` | Google OAuth Web Client Secret for `auth-code` exchange |

### Frontend (`frontend/.env.example`)
| Variable | Required | Example / Default | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | No | `/api` | API base URL (`/api` uses Vite dev proxy to `:5000`) |
| `VITE_GOOGLE_CLIENT_ID` | No | `...apps.googleusercontent.com` | Public Google Client ID (must match backend) |

---

## Database Setup

- **Migrations (`backend/scripts/migrate.js`):** Uses PostgreSQL advisory locks and `public.schema_migrations` inside atomic transactions to apply `001_initial_schema.sql` and `002_google_auth.sql` idempotently.
- **Constraints & Triggers:**
  - `users`: `users_email_unique`, `users_name_not_empty`, `users_email_normalized`, `users_google_sub_unique`, `users_google_sub_not_empty`, `users_auth_method_required` (`password_hash IS NOT NULL OR google_sub IS NOT NULL`).
  - `glucose_readings`: `readings_user_fk` (`ON DELETE CASCADE`), `readings_valid_glucose` (`40–600`), `readings_valid_slot` (4 permitted slots), `readings_unique_daily_slot` (`UNIQUE(user_id, reading_date, time_slot)`), plus `BEFORE INSERT OR UPDATE` future-date trigger (`Asia/Kolkata`, SQLSTATE `23514`).
- **RLS & Role Hardening:** Row-Level Security enabled on `users`, `glucose_readings`, and `schema_migrations`, with table privileges revoked from `PUBLIC`, `anon`, and `authenticated`.

```mermaid
erDiagram
    USERS ||--o{ GLUCOSE_READINGS : owns
    USERS {
        uuid id PK
        varchar name
        varchar email UK
        text password_hash
        text google_sub UK
        timestamptz created_at
        timestamptz updated_at
    }
    GLUCOSE_READINGS {
        uuid id PK
        uuid user_id FK
        date reading_date
        varchar time_slot
        integer glucose_value
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## Demo Account

- **Email:** `demo@example.com`
- **Password:** `GluSyncDemo@2026`
- Click **Try Demo** on `/login` to explore with fictional seeded readings.
- Restore or re-seed sample readings idempotently at any time:
  ```powershell
  cd backend
  npm run db:seed
  ```
- **Notice:** This demo account uses fictional sample data shared across demo visitors; do not enter real medical information.

---

## API Documentation

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/health`, `/health/ready`, `/api/health` | Public | Liveness & PostgreSQL readiness checks |
| `POST` | `/api/auth/register` | Public | Register user with `bcrypt` password hash |
| `POST` | `/api/auth/login` | Public | Authenticate email/password & issue HS256 JWT |
| `POST` | `/api/auth/google` | Public | Verify Google `code` or `credential` (`409 ACCOUNT_LINK_REQUIRED` if password account exists) |
| `POST` | `/api/auth/google/link-password` | Public (`linkToken`) | Link Google to existing password account after password confirmation |
| `POST` | `/api/auth/google/link` | Bearer JWT | Link Google to authenticated user |
| `DELETE` | `/api/auth/google/link` | Bearer JWT | Unlink Google (blocked if no password exists) |
| `GET` | `/api/auth/me` | Bearer JWT | Retrieve authenticated user profile & `hasPassword`/`googleLinked` flags |
| `POST` | `/api/readings` | Bearer JWT | Create glucose reading (`201`) |
| `GET` | `/api/readings?date=YYYY-MM-DD` | Bearer JWT | List owned readings (optional exact date filter) |
| `GET` | `/api/readings/:id` | Bearer JWT | Get owned reading (`404` if missing/unowned) |
| `PATCH` | `/api/readings/:id` | Bearer JWT | Partially update owned reading |
| `DELETE` | `/api/readings/:id` | Bearer JWT | Delete owned reading (`204`) |
| `GET` | `/api/reports/daily?date=YYYY-MM-DD` | Bearer JWT | Daily summary + chronological readings |
| `GET` | `/api/reports/month-to-date?date=YYYY-MM-DD` | Bearer JWT | Month-to-date summary (1st through selected date) |
| `GET` | `/api/reports/previous-month?date=YYYY-MM-DD` | Bearer JWT | Previous full calendar month summary |

Detailed specifications: [Authentication](docs/AUTHENTICATION.md) · [Google OAuth](docs/GOOGLE_AUTHENTICATION.md) · [Readings API](docs/READINGS_API.md) · [Reports API](docs/REPORTS_API.md) · [Database Schema](docs/DATABASE_SCHEMA.md)

---

## Business Rules

- **Glucose Values:** Required whole-number integers from `40` to `600` mg/dL inclusive.
- **Time Slots:** `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner`.
- **Daily Limits:** Maximum 1 reading per slot per day and 4 readings per user per day.
- **Dates & Timezone:** Calendar dates use `Asia/Kolkata` (`APP_TIMEZONE=Asia/Kolkata`); future dates are rejected.
- **Report Calculations:** Highest (`MAX`), lowest (`MIN`), average (`ROUND(AVG, 1)`), and count (`COUNT`) calculated per user over exact calendar boundaries (Daily, Month-to-Date, Previous Calendar Month).

---

## Testing

### Automated Verification Commands

```powershell
# Backend lint, unit/API tests (39/39), and production audit
cd backend
npm run lint
npm test
npm audit --omit=dev

# Backend live PostgreSQL & cross-account isolation tests (36/36)
$env:RUN_DB_INTEGRATION_TESTS='true'; npm run test:db
Remove-Item Env:RUN_DB_INTEGRATION_TESTS -ErrorAction SilentlyContinue

# Frontend lint, React Testing Library tests (21/21), production build, and audit
cd ..\frontend
npm run lint
npm test
npm run build
npm audit --omit=dev
```

- **Verified Automated Baseline:** **96/96 passing** (`39/39` backend unit/API, `36/36` live DB & security isolation, `21/21` frontend), ESLint clean (`0` errors/warnings), Vite build passing, and `0` production dependency vulnerabilities.
- **Manual Browser Verification:** Live browser walkthrough (including signed-in Google OAuth popup and mobile responsiveness) is performed manually using [docs/DEMO_RECORDING_GUIDE.md](docs/DEMO_RECORDING_GUIDE.md).

---

## Security

- **Implemented Controls:** Native `bcrypt` password hashing, HS256 JWTs (`iss`, `aud`, `exp`, UUID `sub`), parameterized SQL queries, SQL `user_id` ownership scoping + PostgreSQL RLS, strict PostgreSQL TLS (`prod-ca-2021.crt`), Helmet headers, explicit CORS allowlist, IP rate limiting on auth routes, `Cache-Control: no-store` on reading/report/auth responses, and server-side Google `auth-code` / ID-token verification with explicit password confirmation before account linking.
- **Known Limitations:**
  - Frontend stores access JWTs in `sessionStorage` (`glusync_access_token`); client-side logout clears local state/storage without server-side JWT revocation prior to `exp`.
  - The short-lived (`5m`) `linkToken` used for password-confirmed Google account linking requires `bcrypt` password verification on every call and is scoped to `audience: 'glusync-link'`, but does not maintain a server-side single-use `jti` revocation list.

---

## Notes

### Assumptions
- **Application Timezone:** `Asia/Kolkata` is used consistently for "today" defaults and future-date validation.
- **Four Daily Slots:** The four assignment-defined slots represent the complete set of daily slots, so `UNIQUE(user_id, reading_date, time_slot)` + `CHECK` on the four slot values enforces the 4-readings-per-day cap atomically.
- **Previous Calendar Month:** Defined as the full preceding calendar month (e.g., selecting `2026-10-15` queries `2026-09-01` through `2026-09-30`), rather than a rolling 30-day window.
- **Scope & Fictional Data:** Seeded readings and demo credentials are fictional and non-clinical.

### Future Improvements
- Pagination on `GET /api/readings` (`?page=1&limit=20`).
- Monthly glucose trend line chart on `/reports`.
- `docker-compose.yml` for local PostgreSQL + app orchestration.
- Redis report caching (invalidated on reading mutations) and BullMQ daily reminder jobs.
- Doctor role with assigned-patient report views.
- `HttpOnly` refresh-token / JWT revocation store (`jti` tracking for logout and `linkToken` single-use enforcement).
- CI/CD pipeline (GitHub Actions) and cloud deployment.

---

## Medical Disclaimer

GluSync is an educational blood glucose recording application built for a hiring assessment. It is **not** a clinically validated medical device and does not provide medical interpretations, diagnoses, or treatment recommendations.

---

## Author

- **Sidhant Hansda**
- B.Tech Information Technology
- Heritage Institute of Technology, Kolkata.
