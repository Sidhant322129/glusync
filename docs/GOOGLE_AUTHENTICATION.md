# GluSync — Google Authentication & CORS Setup Guide

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 6.1 — CORS Stabilization & Google Identity Services  

---

## 1. CORS & Predictable Port Configuration

- **Root Cause of Earlier `5174` CORS Error:** Vite's dev server previously lacked `strictPort: true`, so when port `5173` was already occupied by an existing Vite process, Vite silently started on `5174`. Express's `CORS_ORIGIN=http://localhost:5173` allowlist rightly rejected `Origin: http://localhost:5174` with HTTP `403`.
- **Fix Applied:**
  - `frontend/vite.config.js` now sets `port: 5173` and `strictPort: true`, failing loudly if `5173` is occupied rather than silently moving ports.
  - `frontend/.env.example` sets `VITE_API_URL=/api` so local dev requests use Vite's same-origin `/api` proxy to `http://localhost:5000`.
  - `backend/src/app.js` enforces an explicit comma-separated `CORS_ORIGIN` allowlist (default `http://localhost:5173`), permits requests without an `Origin` header (CLI/health checks), preserves `OPTIONS` preflight, and rejects unauthorized origins with `403`.

---

## 2. Google Authentication Architecture

- **Frontend:** `@react-oauth/google` (`0.13.5`) renders Google Identity Services' official **Continue with Google** button on `/login` and `/register` when `VITE_GOOGLE_CLIENT_ID` is configured.
- **Backend:** `POST /api/auth/google` accepts `{ credential }`, validates via Zod (`googleAuthSchema`), applies the login rate limiter (`10/15m`), verifies the Google ID token cryptographically using `google-auth-library` (`OAuth2Client.verifyIdToken`), checks `aud`, `iss`, `exp`, `email_verified === true`, and `sub`, and issues a standard GluSync HS256 JWT.
- **No Google Client Secret Required:** The GIS ID-token flow uses only the public OAuth Web Client ID (`GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID`). No Gmail, Drive, Calendar, or offline refresh scopes are requested.

---

## 3. Google Cloud Console Setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select or create a project.
2. Configure **Google Auth Platform / OAuth consent screen** (External, Testing or Published, `email` and `profile` scopes only).
3. Create **Credentials → OAuth client ID → Web application**:
   - **Authorized JavaScript origins:** `http://localhost:5173`
   - **Authorized redirect URIs:** `http://localhost:5173`
4. Copy the **Client ID** into both:
   - `backend/.env`: `GOOGLE_CLIENT_ID=<your-client-id>`
   - `frontend/.env`: `VITE_GOOGLE_CLIENT_ID=<your-client-id>`
5. Restart both backend and frontend dev servers.

---

## 4. Account Collision & Linking Policy

1. Look up user by verified `google_sub`. If found, issue GluSync JWT.
2. Otherwise look up user by normalized `email`.
   - If an existing password account uses that email (`google_sub IS NULL`), **do not silently link**. Return `409`: `"An account with this email already exists. Please sign in using your email and password."`
3. Otherwise insert a new Google-only user (`password_hash = NULL`, `google_sub = verified.sub`).
4. Google-only accounts cannot log in via `POST /api/auth/login` (dummy `bcrypt.compare` runs and returns `401` `"Invalid email or password."`).
