# GluSync — Kenpath Assignment Compliance & Submission Checklist

**Application:** GluSync (*Stay in sync with your health.*)  
**Original Assignment:** Sweety – Blood Glucose Tracker (MERN + PostgreSQL)  
**Submission Deadline:** Saturday, December 19, 2026  

---

## 1. Mandatory Assignment Requirements

| Requirement | Status | Implementation & Test Evidence |
| :--- | :--- | :--- |
| User registration (`name`, `email`, `password`) & login | **PASS** | `POST /api/auth/register`, `POST /api/auth/login`, `RegisterPage.jsx`, `LoginPage.jsx` (`auth.test.js`, `auth.test.jsx`) |
| `bcrypt` password hashing (never plaintext) | **PASS** | Native `bcrypt` (`auth.service.js`), `password_hash` omitted in `sanitizeUser` |
| User-specific data isolation | **PASS** | `WHERE user_id = $1` on all reading/report SQL + PostgreSQL RLS (`security.isolation.integration.test.js`) |
| Create, view, edit & delete readings (`reading_date`, `time_slot`, `glucose_value` mg/dL) | **PASS** | `POST/GET/PATCH/DELETE /api/readings`, `DashboardPage.jsx`, `ReadingsPage.jsx` (`readings.test.js`, `readings.integration.test.js`) |
| Four slots: Morning (fasting), After breakfast, After lunch, After dinner | **PASS** | `reading.schema.js`, `001_initial_schema.sql` (`readings_valid_slot`), `TIME_SLOTS` |
| Required glucose value: `"Please enter a glucose value."` | **PASS** | `reading.schema.js`, `validation.js` (`readings.test.js`, `validation.test.js`) |
| Whole number `40–600`: `"Value must be between 40 and 600 mg/dl."` | **PASS** | `reading.schema.js`, `readings_valid_glucose`, `validation.js` |
| One reading per slot per day: `"You already have an <Slot> reading for this date."` | **PASS** | `reading.service.js`, `readings_unique_daily_slot` |
| Max 4 readings per day: `"You can add only 4 readings per day."` | **PASS** | `reading.service.js` + `readings_valid_slot` + `readings_unique_daily_slot` |
| No future dates: `"Date cannot be in the future."` | **PASS** | `utils/date.js` (`Asia/Kolkata`), `readings_no_future_date` DB trigger |
| Daily report (highest, lowest, avg 1 decimal, count, chronological slot list, empty state) | **PASS** | `GET /api/reports/daily`, `ReportsPage.jsx` (`reports.test.js`, `reports.integration.test.js`, `readings-reports.test.jsx`) |
| Month-to-date report (1st of month through selected date) | **PASS** | `GET /api/reports/month-to-date` (`reports.test.js`, `reports.integration.test.js`) |
| Previous calendar month report (not rolling 30 days) | **PASS** | `GET /api/reports/previous-month` (`reports.test.js`, `reports.integration.test.js`) |

---

## 2. Optional Bonus Features (From Original Email)

| Optional Feature | Status | Notes |
| :--- | :--- | :--- |
| Frontend tests with React Testing Library for the reading form | **PASS** | `frontend/tests/readings-reports.test.jsx` (`3/3` passing, `21/21` total frontend tests) |
| Pagination on `GET /readings` (`?page=1&limit=20`) | **NOT IMPLEMENTED** | Listed in `README.md` Future Improvements |
| Line chart of readings over the month (e.g. Recharts) | **NOT IMPLEMENTED** | `ReportsPage.jsx` includes a daily slot bar chart only; this does not satisfy the monthly line-chart bonus |
| Docker (`docker-compose.yml`) | **NOT IMPLEMENTED** | Listed in `README.md` Future Improvements |
| Redis report caching | **NOT IMPLEMENTED** | Listed in `README.md` Future Improvements |
| BullMQ daily reminder job | **NOT IMPLEMENTED** | Listed in `README.md` Future Improvements |
| Doctor role | **NOT IMPLEMENTED** | Listed in `README.md` Future Improvements |

*Additional non-email enhancements implemented:* Google OAuth (`auth-code` flow), password-confirmed Google account linking & Profile Connected Accounts, Light/Dark/System themes, Motion animations, and Try Demo.

---

## 3. Submission Deliverables & Current Status

- [x] `README.md` with install, DB setup, run, test, and Notes (assumptions & improvements) — **PASS**
- [x] `.env.example` files (`backend/.env.example`, `frontend/.env.example`) with zero real secrets — **PASS**
- [x] Demo seed script (`backend/scripts/seed.js`, `npm run db:seed`) — **PASS**
- [x] **GitHub publication:** Public repository published on `main` at https://github.com/Sidhant322129/glusync — **PASS**
- [ ] **Manual browser verification & screen recording:** Record 2–3 min walkthrough ([DEMO_RECORDING_GUIDE.md](DEMO_RECORDING_GUIDE.md)) — **PENDING**
- [ ] **Email reply:** Reply to the Kenpath assessment email with the public GitHub repository link and recording — **PENDING**
