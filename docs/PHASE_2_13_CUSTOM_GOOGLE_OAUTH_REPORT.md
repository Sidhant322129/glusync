# GluSync — Phase 2.13 Custom Google OAuth Button (`auth-code` Flow) Report

**Application:** GluSync (*Stay in sync with your health.*)  
**Final Status:** **PASS** (Backend `37/37`, Frontend `19/19`, ESLint, Vite build, and 0-vulnerability production audits passing; live Google Cloud `auth-code` sign-in requires adding `GOOGLE_CLIENT_SECRET` to `backend/.env`)

---

## 1. Summary of Solution

Replaced the Google Identity Services `<GoogleLogin />` cross-origin `<iframe>` button with a native, theme-aware React button powered by `@react-oauth/google`'s `useGoogleLogin({ flow: 'auth-code' })` hook and server-side authorization-code exchange in `POST /api/auth/google`.

This completely eliminates Google's cross-origin iframe and its white background in dark mode while preserving official Google branding (`GoogleGLogo` + `"Continue with Google"`), `google-auth-library` ID-token verification, and conservative email-collision security.

---

## 2. Visual & UX Implementation

- **Light Mode (`.glu-btn-google`):** `#FFFFFF` background, `1px solid #D1D5DB` border, `#0F172A` text, `#F8FAFC` hover background.
- **Dark Mode (`html.dark .glu-btn-google`):** `#1E293B` background, `1px solid #334155` border, `#F1F5F9` text, `#273449` hover background.
- **Common Behavior:** Full-width (`w-full`, `min-h-[44px]`, `rounded-xl`), official multicolored Google `G` SVG (`18×18`), `"Continue with Google"` label, `Loader2` loading spinner and `disabled` state during submission, `motion/react` hover/press micro-interactions respecting `prefers-reduced-motion`, and zero personalized account name, email, or avatar.
- **Pages Covered:** Shared `GoogleSignInSection.jsx` on both `/login` and `/register`.

---

## 3. Backend Authorization-Code Exchange

- **[backend/src/config/env.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/config/env.js) & [backend/.env.example](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/.env.example):** Added `GOOGLE_CLIENT_SECRET` (never exposed to the frontend).
- **[backend/src/schemas/auth.schema.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/schemas/auth.schema.js):** Updated `googleAuthSchema` to accept `{ code }` (new `auth-code` flow) or `{ credential }` (backward-compatible ID-token flow) with `.strict()` validation.
- **[backend/src/utils/googleAuth.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/utils/googleAuth.js):** Added `verifyGoogleIdToken.exchangeCode(code, clientId, clientSecret)` using `OAuth2Client(clientId, clientSecret, 'postmessage')`, calling `getToken(code)` and verifying the returned `id_token` (`aud`, `iss`, `email_verified`, `sub`, `exp`).
- **[backend/src/routes/auth.routes.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/routes/auth.routes.js) & [backend/src/services/auth.service.js](file:///c:/Users/sidha/OneDrive/Desktop/glusync/backend/src/services/auth.service.js):** Wired `googleClientSecret` and `code` exchange into `loginWithGoogle`.

---

## 4. Verification Results

| Check | Command | Result | Details |
| :--- | :--- | :--- | :--- |
| Backend Lint | `cd backend && npm run lint` | **PASS** | `eslint .` exited `0` |
| Backend Unit/API Tests | `cd backend && npm test` | **PASS** | `5` suites, **`37/37` passing** (including `auth-code` exchange & missing-secret `503` test) |
| Backend Prod Audit | `cd backend && npm audit --omit=dev` | **PASS** | `0` vulnerabilities |
| Frontend Lint | `cd frontend && npm run lint` | **PASS** | `eslint .` exited `0` |
| Frontend Tests | `cd frontend && npm test` | **PASS** | `5` files, **`19/19` passing** (native button, no `<iframe>`, `flow: 'auth-code'`, Light/Dark classes) |
| Frontend Build | `cd frontend && npm run build` | **PASS** | `vite build` succeeded in `3.46s` |
| Frontend Prod Audit | `cd frontend && npm audit --omit=dev` | **PASS** | `0` vulnerabilities |

---

## 5. Required Local Configuration for Live Google Sign-In

Add your OAuth Web Application Client Secret from Google Cloud Console to `backend/.env` (never commit it):

```env
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
```
