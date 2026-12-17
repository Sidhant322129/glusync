# GluSync

**Stay in sync with your health.**

GluSync is a Blood Glucose Tracker web application built with React + Vite, Express.js, and Supabase PostgreSQL.

## Phase 1 Architecture

```text
glusync/
├── backend/
│   ├── certs/
│   │   └── prod-ca-2021.crt      # Supabase Root CA certificate (public trust material)
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.js             # Bounded pg.Pool, strict TLS, SELECT 1 health check
│   │   │   └── env.js            # Environment variable validation (dotenv)
│   │   ├── routes/
│   │   │   └── health.routes.js  # /health, /health/ready, and /api/health
│   │   ├── app.js                # Express app factory (Helmet, CORS, 100kb JSON, errors)
│   │   └── server.js             # HTTP server & graceful shutdown
│   ├── tests/
│   │   └── health.test.js        # Supertest + node:test API verification (11 tests)
│   ├── .env.example
│   ├── eslint.config.js
│   ├── package-lock.json
│   └── package.json
├── docs/
│   └── PHASE_1_SETUP_REPORT.md
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   └── client.js         # Axios HTTP client (VITE_API_URL + Vite /api proxy)
│   │   ├── pages/
│   │   │   ├── HomePage.jsx      # Phase 1 landing & live API health check with retry
│   │   │   └── NotFoundPage.jsx
│   │   ├── App.jsx               # React Router configuration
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

## Prerequisites

- Node.js 22 LTS
- npm
- Supabase PostgreSQL connection string and Supabase Root CA certificate (`prod-ca-2021.crt`) for strict TLS verification (`rejectUnauthorized: true`)

## Environment Setup

1. Configure backend environment variables in `backend/.env` (see `backend/.env.example`):

   ```env
   PORT=5000
   NODE_ENV=development
   CORS_ORIGIN=http://localhost:5173
   APP_TIMEZONE=Asia/Kolkata
   JWT_SECRET=replace-with-a-64-hex-character-random-secret
   JWT_EXPIRES_IN=1h
   BCRYPT_ROUNDS=12
   GOOGLE_CLIENT_ID=
   DATABASE_URL=
   DATABASE_SSL_CA_PATH=
   ```

   Download `prod-ca-2021.crt` from your Supabase Dashboard (**Project Settings → Database → SSL Configuration**) and set `DATABASE_SSL_CA_PATH` (or `NODE_EXTRA_CA_CERTS`) so `pg.Pool` verifies the Supabase certificate chain with `rejectUnauthorized: true`.

2. Optionally configure `frontend/.env` (see `frontend/.env.example`):

   ```env
   # Base URL for GluSync API requests ('/api' uses Vite's dev proxy to http://localhost:5000)
   VITE_API_URL=/api
   VITE_GOOGLE_CLIENT_ID=
   ```

   When `VITE_API_URL` is unset in local development, Axios uses relative `/api` paths proxied by Vite to `http://localhost:5000`.

## API Endpoints (Phase 1)

- `GET /`: API metadata (`name`, `tagline`, `version`).
- `GET /health`: Independent liveness probe (does not depend on the database).
- `GET /health/ready`: Readiness probe executing `SELECT 1` (returns `200` when connected, `503` when unavailable).
- `GET /api/health`: Frontend compatibility health endpoint returning service status and sanitized database status.

## Running Locally (PowerShell)

Start the backend API:

```powershell
cd backend
npm install
npm run dev
```

Start the frontend app in a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- Liveness: `http://localhost:5000/health`
- Readiness: `http://localhost:5000/health/ready`
- Frontend-compatible health: `http://localhost:5000/api/health`

## Authentication API (Phase 3)

- `POST /api/auth/register` — Register with `name`, `email`, `password` (returns `201` `{ user }`, rate limit `5/15m`).
- `POST /api/auth/login` — Log in with `email`, `password` (returns `200` `{ token, user }`, rate limit `10/15m`).
- `POST /api/auth/google` — Authenticate with a Google Identity Services ID token `{ credential }` (returns `200` `{ token, user }`, `409` on password-account email collision).
- `GET /api/auth/me` — Protected profile endpoint (`Authorization: Bearer <token>`).

See [docs/GOOGLE_AUTHENTICATION.md](docs/GOOGLE_AUTHENTICATION.md) for Google Cloud setup and [docs/MANUAL_VERIFICATION_GUIDE.md](docs/MANUAL_VERIFICATION_GUIDE.md) for step-by-step manual testing.

## Demo Seed & Fictional Credentials

Seed the development database idempotently with a fictional demo user and sample `Asia/Kolkata` readings:

```powershell
cd backend
npm run db:seed
```

- **Demo Email:** `demo@example.com`
- **Demo Password:** `GluSyncDemo@2026`

> **Note:** These are fictional development/demo credentials, and GluSync is a hiring-assignment demonstration application, not a clinically validated medical system.

## Glucose Readings API (Phase 4)

All `/api/readings` endpoints require `Authorization: Bearer <token>` and return `Cache-Control: no-store`:

- `POST /api/readings` — Create a reading (`reading_date`, `time_slot`, `glucose_value` integer `40–600`).
- `GET /api/readings` — List authenticated user's readings (optional `?date=YYYY-MM-DD`).
- `GET /api/readings/:id` — Retrieve an owned reading (`404` if missing or not owned).
- `PATCH /api/readings/:id` — Partially update an owned reading.
- `DELETE /api/readings/:id` — Delete an owned reading (`204` empty body).

**Permitted `time_slot` values:** `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner` (max 4 readings/day, 1 per slot/day, no future `Asia/Kolkata` dates).

## Reports API (Phase 5)

All `/api/reports/*` endpoints require `Authorization: Bearer <token>` and return `Cache-Control: no-store`. If `?date=YYYY-MM-DD` is omitted, they default to today's `Asia/Kolkata` calendar date:

- `GET /api/reports/daily?date=YYYY-MM-DD` — Summary (`highest`, `lowest`, `average` rounded to 1 decimal, `count`) plus chronological `readings`.
- `GET /api/reports/month-to-date?date=YYYY-MM-DD` — Summary from the 1st of `date`'s month through `date` inclusive.
- `GET /api/reports/previous-month?date=YYYY-MM-DD` — Summary for the entire preceding calendar month (not a rolling 30-day window).

Empty periods return `200 OK` with `null` statistics, `count: 0`, and `"No readings available for this period."`.

## Frontend Routes & Features (Phase 6)

Built with React 19, Tailwind CSS v4, Vanilla CSS design tokens, Anime.js v5, Lucide React, Axios, and React Router:

- `/login` & `/register` — Public authentication pages (including fictional Demo Login for `demo@example.com` / `GluSyncDemo@2026`).
- `/dashboard` — Daily progress (`n/4`), daily summary stats, 4 chronological slots, and monthly overviews.
- `/readings` — Date-filtered 4-slot view + full reading history with Add, Edit, and Delete confirmation.
- `/reports` — Daily, Month-to-Date, and Previous Calendar Month reports with 1-decimal averages and empty states.
- `/profile` — Authenticated account details and logout.

## Automated Verification

Backend unit tests (`node --test` + `supertest`) and linting:

```powershell
cd backend
npm test
npm run lint
```

Database migration and live PostgreSQL integration tests:

```powershell
cd backend
npm run db:migrate
$env:RUN_DB_INTEGRATION_TESTS='true'; npm run test:db
```

Frontend tests, linting, and production build:

```powershell
cd frontend
npm test
npm run lint
npm run build
```
