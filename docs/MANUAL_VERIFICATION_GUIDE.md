# GluSync — Manual Verification Guide (Phases 1–6.1)

Use this PowerShell guide to manually verify every phase of GluSync end-to-end on Windows (`http://localhost:5173` and `http://localhost:5000`).

---

## 1. Prerequisites & Starting Servers

1. Ensure `backend/.env` has `DATABASE_URL`, `DATABASE_SSL_CA_PATH`, `JWT_SECRET`, `APP_TIMEZONE=Asia/Kolkata`, `CORS_ORIGIN=http://localhost:5173`, and (for Google sign-in) `GOOGLE_CLIENT_ID`.
2. Ensure `frontend/.env` has `VITE_API_URL=/api` and (for Google sign-in) `VITE_GOOGLE_CLIENT_ID` matching `GOOGLE_CLIENT_ID`.
3. Run migrations & demo seed:
   ```powershell
   cd backend
   npm run db:migrate
   npm run db:seed
   ```
4. Start backend (Terminal 1):
   ```powershell
   cd backend
   npm run dev
   ```
5. Start frontend (Terminal 2 — fails if `5173` is already occupied due to `strictPort: true`):
   ```powershell
   cd frontend
   npm run dev
   ```

---

## 2. Phase 1–2 Verification (Health, DB & Schema)

- **Health & Readiness:**
  ```powershell
  Invoke-RestMethod http://localhost:5000/health
  Invoke-RestMethod http://localhost:5000/health/ready
  Invoke-RestMethod http://localhost:5173/api/health
  ```
  - **Expected:** `200 OK`, `database.connected: true`, `message: "Connected to PostgreSQL"`.
- **Automated DB Tests:**
  ```powershell
  cd backend
  $env:RUN_DB_INTEGRATION_TESTS='true'; npm run test:db; Remove-Item Env:RUN_DB_INTEGRATION_TESTS
  ```

---

## 3. Phase 3 & 6.1 Verification (Auth, CORS & Google Sign-In)

1. Open `http://localhost:5173` while logged out → redirects to `/login`.
2. **CORS Check:** Confirm browser requests from `http://localhost:5173` succeed with zero `Origin not allowed by CORS` errors.
3. **Register & Login:**
   - Go to `/register`, create an isolated test user (e.g., `manual.test@example.com`), confirm redirect to `/login`.
   - Log in with that account → redirects to `/dashboard`.
   - Refresh the page → session restores via `GET /api/auth/me`.
4. **Google Sign-In (after setting `GOOGLE_CLIENT_ID` & `VITE_GOOGLE_CLIENT_ID`):**
   - Click **Continue with Google** on `/login` or `/register` → complete Google popup → redirects to `/dashboard`.
   - Test collision: attempt Google sign-in with an email already registered via password → displays `409` conflict message.

---

## 4. Phase 4–6 Verification (Readings CRUD & Reports)

1. On `/readings`, select today's IST date or a historical date.
2. Add all 4 slots (`Morning (fasting)`, `After breakfast`, `After lunch`, `After dinner`). Verify progress shows `4/4`.
3. Test validation errors: empty value (`"Please enter a glucose value."`), `39` / `601` / `110.5` (`"Value must be between 40 and 600 mg/dl."`), future date (`"Date cannot be in the future."`).
4. Edit an existing reading's value and confirm `Dashboard` and `Reports` update immediately.
5. Delete a reading via the confirmation dialog and confirm count drops to `3/4`.
6. On `/reports`, switch between **Daily**, **Month-to-Date**, and **Previous Month** tabs; verify 1-decimal averages and empty-state `—` / `0` display.
7. **Demo Account Check:** Log out and click **Demo Login** (`demo@example.com` / `GluSyncDemo@2026`) → verify sample readings load without modifying them.

---

## 5. Safe Cleanup of Manual Test Account

Delete only your temporary manual test account (never `demo@example.com`) using `psql` or Supabase SQL Editor:
```sql
DELETE FROM public.users WHERE email = 'manual.test@example.com';
```

---

## 6. Evidence Checklist

- [ ] `login-desktop.png` (showing Demo Login & Google button if configured)
- [ ] `dashboard-desktop.png` & `dashboard-mobile.png`
- [ ] `readings-desktop.png` & `add-reading-mobile.png`
- [ ] `reports-desktop.png` & `reports-mobile.png`
