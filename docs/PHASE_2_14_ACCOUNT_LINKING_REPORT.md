# GluSync — Phase 2.14 Secure Google OAuth Account Linking Report

**Application:** GluSync (*Stay in sync with your health.*)  
**Final Status:** **PASS** (Backend `39/39`, Live DB & Security `36/36`, Frontend `21/21`, ESLint, Vite build, and 0-vulnerability production audits passing)

---

## 1. Executive Summary

Implemented secure, explicit account linking between existing email/password accounts and Google OAuth accounts without automatic email-based account takeover, duplicate users, or loss of existing glucose readings and reports.

- **New Google user:** Creates a Google-only account (`password_hash = NULL`, `google_sub = verified.sub`).
- **Existing linked Google user:** Authenticates directly via `google_sub`.
- **Existing password account with matching email:** Returns `409 Conflict` (`code: 'ACCOUNT_LINK_REQUIRED'`) with a short-lived (`5m`), single-purpose `linkToken` (`audience: 'glusync-link'`), prompting the user to confirm their current password in a themed modal (`POST /api/auth/google/link-password`) before linking `google_sub` in an atomic `BEGIN ... SELECT ... FOR UPDATE ... COMMIT` PostgreSQL transaction.
- **Authenticated Profile management:** Added **Connected Accounts** to `ProfilePage.jsx` (`POST /api/auth/google/link` and `DELETE /api/auth/google/link`), preventing users from unlinking their only active sign-in method (`400` in service + `users_auth_method_required` in PostgreSQL).

---

## 2. Database & Schema Controls

- **No destructive migration required:** `backend/database/migrations/002_google_auth.sql` already enforces:
  - `users_google_sub_unique UNIQUE (google_sub)`
  - `users_google_sub_not_empty CHECK (google_sub IS NULL OR char_length(btrim(google_sub)) > 0)`
  - `users_auth_method_required CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL)`
- **Atomic Transactions:** `linkGoogleWithPassword`, `linkGoogleToAuthenticatedUser`, and `unlinkGoogleFromAuthenticatedUser` execute inside PostgreSQL transactions with `SELECT ... FOR UPDATE` row locking, preserving `user.id`, `password_hash`, and all `glucose_readings` records.

---

## 3. Security Controls

- **No Automatic Email Takeover:** Matching email never silently links `google_sub`; password re-verification (`bcrypt.compare`) or an active authenticated JWT session (`req.user.id`) with matching verified email is required.
- **Single-Purpose Linking Token:** `signGoogleLinkToken` / `verifyGoogleLinkToken` use `HS256`, `issuer: 'glusync-api'`, `audience: 'glusync-link'`, `purpose: 'google_link'`, and `5m` expiry. `auth.middleware.js` (`audience: 'glusync-client'`) rejects `linkToken` on protected API routes.
- **Safe User Projection:** `sanitizeUser` exposes only boolean flags (`hasPassword`, `googleLinked`) and never returns `password_hash` or `google_sub`.

---

## 4. Files Modified

- **Backend:**
  - [backend/src/utils/errors.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/utils/errors.js)
  - [backend/src/app.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/app.js)
  - [backend/src/utils/jwt.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/utils/jwt.js)
  - [backend/src/schemas/auth.schema.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/schemas/auth.schema.js)
  - [backend/src/services/auth.service.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/services/auth.service.js)
  - [backend/src/controllers/auth.controller.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/controllers/auth.controller.js)
  - [backend/src/routes/auth.routes.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/routes/auth.routes.js)
  - [backend/tests/googleAuth.test.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/tests/googleAuth.test.js)
  - [backend/tests/security.isolation.integration.test.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/tests/security.isolation.integration.test.js)
- **Frontend:**
  - [frontend/src/services/auth.api.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/frontend/src/services/auth.api.js)
  - [frontend/src/context/AuthContext.jsx](file:///c:/Users/sidha/OneDrive/Desktop/glusync/frontend/src/context/AuthContext.jsx)
  - [frontend/src/components/auth/GoogleSignInSection.jsx](file:///c:/Users/sidha/OneDrive/Desktop/glusync/frontend/src/components/auth/GoogleSignInSection.jsx)
  - [frontend/src/pages/ProfilePage.jsx](file:///c:/Users/sidha/OneDrive/Desktop/glusync/frontend/src/pages/ProfilePage.jsx)
  - [frontend/tests/google-auth.test.jsx](file:///c:/Users/sidha/OneDrive/Desktop/glusync/frontend/tests/google-auth.test.jsx)

---

## 5. Verification Results (Actual Run Output)

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Backend Lint | `cd backend && npm run lint` | **PASS** | `eslint .` exited `0` |
| Backend Unit/API Tests | `cd backend && npm test` | **PASS** | `5` suites, **`39/39` passing** |
| Backend Live DB & Security Tests | `cd backend && $env:RUN_DB_INTEGRATION_TESTS='true'; npm run test:db` | **PASS** | `4` suites, **`36/36` passing** (including reading preservation & concurrent `users_google_sub_unique` test) |
| Backend Prod Audit | `cd backend && npm audit --omit=dev` | **PASS** | `0` vulnerabilities |
| Frontend Lint | `cd frontend && npm run lint` | **PASS** | `eslint .` exited `0` |
| Frontend Tests | `cd frontend && npm test` | **PASS** | `5` files, **`21/21` passing** |
| Frontend Build | `cd frontend && npm run build` | **PASS** | `vite build` succeeded in `3.33s` |
| Frontend Prod Audit | `cd frontend && npm audit --omit=dev` | **PASS** | `0` vulnerabilities |
| **Total Automated Tests** | — | **PASS** | **`96/96` passing** |

---

## 6. Remaining Limitations

- Live Google OAuth popup linking in Chrome depends on valid `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `backend/.env` and `VITE_GOOGLE_CLIENT_ID` in `frontend/.env` (verified structurally in tests; live Google popup interaction requires manual browser verification).
- Authenticated `POST /api/auth/google/link` requires the verified Google email to match the GluSync account's email address to prevent accidental identity mismatch.
