# GluSync — Phase 6.1 Verification Report

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 6.1 — CORS Resolution, Google Authentication & Regression Verification  
**Date:** December 17, 2026  

---

## 1. Summary of Changes

1. **CORS & Vite Port Stabilization:**
   - Added `strictPort: true` to `frontend/vite.config.js` so Vite stays on `5173` instead of silently switching to `5174`.
   - Added regression tests in `backend/tests/health.test.js` for comma-separated `CORS_ORIGIN` allowlists, `OPTIONS` preflight, no-Origin requests, and `403` rejection.
2. **PostgreSQL Migration (`002_google_auth.sql`):**
   - Added `google_sub TEXT`, `users_google_sub_unique`, `users_google_sub_not_empty`, `users_auth_method_required`, and allowed `password_hash` to be `NULL` for Google-only accounts.
   - Applied via `npm run db:migrate` and verified idempotent on repeat run.
3. **Backend Google Auth & Password Compatibility:**
   - Installed `google-auth-library` (`^10.x` / see `package-lock.json`).
   - Added `GOOGLE_CLIENT_ID` (optional) in `backend/src/config/env.js`, `googleAuthSchema` in `auth.schema.js`, `createGoogleTokenVerifier` in `utils/googleAuth.js`, `loginWithGoogle` in `auth.service.js`, and `POST /api/auth/google` in `auth.routes.js`.
   - Updated `auth.service.js` `login()` so Google-only accounts (`password_hash === null`) run dummy `bcrypt.compare` and return `401` `"Invalid email or password."` instead of throwing a bcrypt error.
   - Configured Helmet `crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }` for GIS popup compatibility.
4. **Frontend Google Sign-In:**
   - Installed `@react-oauth/google` (`0.13.5`).
   - Added `GoogleSignInSection.jsx` to `LoginPage.jsx` and `RegisterPage.jsx`, `googleLoginRequest` in `auth.api.js`, and `loginWithGoogle` in `AuthContext.jsx`.

---

## 2. Automated Verification Results

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Backend Unit & Auth Tests | `cd backend; npm test` | **PASS** | 36/36 tests passed across 5 suites (`health`, `auth`, `googleAuth`, `readings`, `reports`) |
| Backend Live DB Integration | `cd backend; $env:RUN_DB_INTEGRATION_TESTS='true'; npm run test:db` | **PASS** | 29/29 subtests passed across 3 suites (`database` 24/24, `readings` 2/2, `reports` 3/3) |
| Backend ESLint | `cd backend; npm run lint` | **PASS** | 0 errors, 0 warnings |
| Frontend Unit & UI Tests | `cd frontend; npm test` | **PASS** | 13/13 tests passed across 4 files (`validation`, `auth`, `google-auth`, `readings-reports`) |
| Frontend ESLint & Build | `cd frontend; npm run lint; npm run build` | **PASS** | 0 lint errors/warnings; 2,399 modules built |
| Audits (`--omit=dev`) | `npm audit --omit=dev` (BE & FE) | **PASS** | 0 production vulnerabilities in backend and frontend |
| Audits (Full) | `npm audit` (BE & FE) | **INFO** | Frontend: 0; Backend: 2 moderate dev-only `minimatch` advisories via `nodemon` |

---

## 3. Manual / Live Browser Checks Pending User Action

- **Live Google Sign-In:** **NOT RUN** — Pending user configuring `GOOGLE_CLIENT_ID` (backend `.env`) and `VITE_GOOGLE_CLIENT_ID` (frontend `.env`) from Google Cloud Console.
- **Manual Browser Walkthrough:** Follow [MANUAL_VERIFICATION_GUIDE.md](file:///C:/Users/sidha/OneDrive/Desktop/glusync/docs/MANUAL_VERIFICATION_GUIDE.md) on `http://localhost:5173`.

---

## 4. Git Commits

Phase 6.1 local commits on `main` (not pushed to GitHub):
- `503c57f` — `fix(config): stabilize Vite port and CORS allowlist`
- `88f975e` — `feat(database): support Google authentication identities`
- `194e011` — `feat(auth): integrate verified Google identity authentication`
- `a019168` — `feat(frontend): add Google sign-in to authentication pages`
- `781d570` — `test(auth): verify Google authentication and existing regressions`
- *(Documentation commit created immediately after this edit)*
