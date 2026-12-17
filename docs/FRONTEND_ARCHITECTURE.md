# GluSync — Frontend Architecture & Design System

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 6 — React 19 + Tailwind CSS + Anime.js + Axios Frontend  

> **Disclaimer:** GluSync is a hiring-assignment demonstration application, not a clinically validated medical system. It does not provide medical interpretations or recommendations.

---

## 1. Technology Stack & Installed Versions

- **UI Framework:** `react` (`19.0.0`), `react-dom` (`19.0.0`)
- **Routing:** `react-router-dom` (`7.1.5`)
- **HTTP Client:** `axios` (`1.7.9`)
- **Styling:** `tailwindcss` (`4.3.5`) + `@tailwindcss/vite` (`4.3.5`) + Vanilla CSS design tokens
- **Animations:** `animejs` (`5.1.0` — `animate`, `stagger`, `createScope`)
- **Icons:** `lucide-react` (`1.94.0`)
- **Testing:** `vitest` (`5.1.2`), `@testing-library/react` (`16.3.3`), `@testing-library/jest-dom` (`8.0.0`), `@testing-library/user-event` (`14.6.15`), `jsdom` (`29.1.1`)

---

## 2. Component & Routing Architecture

```mermaid
flowchart TD
    App["App (BrowserRouter > NotificationProvider > AuthProvider)"]
    App --> Root["/ -> RootRedirect"]
    App --> Pub["PublicRoute (/login, /register)"]
    App --> Prot["ProtectedRoute (Outlet)"]
    Pub --> AuthL["AuthLayout"]
    AuthL --> Login["LoginPage"]
    AuthL --> Reg["RegisterPage"]
    Prot --> AppL["AppLayout (Sidebar + Header + Mobile Bottom Nav)"]
    AppL --> Dash["DashboardPage"]
    AppL --> Read["ReadingsPage"]
    AppL --> Rep["ReportsPage"]
    AppL --> Prof["ProfilePage"]
    Dash --> Mod["ReadingModal + ConfirmDialog"]
    Read --> Mod
```

---

## 3. Folder Structure

- `src/styles/`: `globals.css` (`@import 'tailwindcss'`), `variables.css` (design tokens), `components.css` (custom component classes, skeletons, reduced-motion rules).
- `src/utils/`: `constants.js`, `date.js` (`Asia/Kolkata` via `Intl.DateTimeFormat().formatToParts`), `validation.js`, `errors.js`, `format.js`, `navigation.js`.
- `src/services/`: `api.js` (Axios client, Bearer token attachment, session-generation-guarded 401 handler), `auth.api.js`, `readings.api.js`, `reports.api.js`.
- `src/context/`: `AuthContext.jsx`, `NotificationContext.jsx`.
- `src/hooks/`: `useAuth.js`, `useReadings.js`, `useReports.js`, `useAnimations.js`.
- `src/layouts/`: `AuthLayout.jsx`, `AppLayout.jsx`.
- `src/components/`: `auth/RouteGuards.jsx`, `common/` (`BrandLogo.jsx`, `Modal.jsx`, `States.jsx`), `readings/` (`DailySlots.jsx`, `ReadingForm.jsx`), `reports/ReportSummary.jsx`.
- `src/pages/`: `LoginPage.jsx`, `RegisterPage.jsx`, `DashboardPage.jsx`, `ReadingsPage.jsx`, `ReportsPage.jsx`, `ProfilePage.jsx`, `NotFoundPage.jsx`.

---

## 4. Authentication, Axios & Session Storage Model

- **Session Storage Choice:** Access JWTs are stored in `sessionStorage` (`glusync_access_token`) with user profile in React state. Note: `sessionStorage` is accessible to JavaScript (unlike `HttpOnly` cookies) and client-side logout clears local state/storage without revoking an already-issued JWT before its `exp`.
- **Initialization:** On mount, `AuthContext` calls `GET /api/auth/me` if a token exists; invalid/expired tokens are cleared, while network failures present a retryable session verification state.
- **Session Generation Guard:** `api.js` increments `sessionGeneration` on login/logout so an in-flight `401` from an older session cannot clear a newer authenticated session. `401` responses on `/auth/login` or `/auth/register` never trigger session-expired logout.

---

## 5. Styling, Anime.js & Accessibility

- **Design Tokens:** Primary teal `#0D9488`, deep teal `#0F766E` (used for white-text buttons to ensure AA contrast), soft/pale mint `#CCFBF1`/`#F0FDFA`, slate text `#0F172A`/`#64748B`, neutral glucose values (no medical colour-coding).
- **Anime.js v5 (`createScope`, `animate`, `stagger`):** Used for auth/dashboard/report card staggers, modal entrance, and daily progress bar fill. All animations check `prefers-reduced-motion: reduce` and call `scope.revert()` / `anim.pause()` on unmount.
- **Accessibility:** Native buttons/inputs/labels, `aria-invalid` + `aria-describedby` error associations, `role="dialog"` + `aria-modal="true"` + Escape dismissal + focus restoration, `role="tablist"`/`role="tab"`, `aria-live="polite"` toast regions, and `>= 40px` touch targets.

---

## 6. Environment Variables

- `VITE_API_URL=/api` (default in `frontend/.env.example`): Relative `/api` uses Vite's dev proxy to `http://localhost:5000`; `resolveApiBaseUrl()` normalizes trailing slashes and avoids `/api/api` duplication.
