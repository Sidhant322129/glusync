# GluSync — 2–3 Minute Demonstration Recording Guide

**Application:** GluSync (*Stay in sync with your health.*)  
**Target Duration:** 2 minutes 30 seconds  

> **Safety Rule:** Use only the fictional demo account (**Try Demo**) or a temporary test account. Never open `.env` files, `sessionStorage` JWTs, or personal health data during the recording.

---

## Recording Script (Prioritizing Mandatory Requirements)

1. **Project Introduction (0:00 – 0:20)**
   - Open `http://localhost:5173/login`.
   - Introduce **GluSync** (*Stay in sync with your health.*), built for Kenpath's **Sweety – Blood Glucose Tracker** assessment using React 19, Node.js/Express, and Supabase PostgreSQL.

2. **Login / Try Demo (0:20 – 0:35)**
   - Click **Try Demo** on `/login` to authenticate with the seeded fictional account (`demo@example.com`).

3. **Dashboard Overview (0:35 – 0:55)**
   - Show the selected `Asia/Kolkata` date, `n/4` daily progress bar, summary stat cards (**Highest**, **Lowest**, **Average** to 1 decimal place, **Daily Readings**), and the 4 chronological daily slots.

4. **Adding a Reading & Validation Error (0:55 – 1:25)**
   - Open **Add reading** (on Dashboard or `/readings`).
   - Enter an out-of-range value (e.g., `39` or `601`) to show `"Value must be between 40 and 600 mg/dl."`, or attempt a duplicate slot to show `"You already have an <Slot> reading for this date."`.
   - Submit a valid whole-number reading (e.g., `118` mg/dL) and show the updated daily count and summary.

5. **Editing & Deleting Readings (1:25 – 1:45)**
   - Edit the newly added reading (e.g., `118` -> `122`), save, and then delete it via the confirmation dialog.

6. **Daily, Month-to-Date & Previous Calendar Month Reports (1:45 – 2:20)**
   - Open `/reports` and walk through:
     - **Daily** report (summary + chronological slot list).
     - **Month-to-Date** report (1st of the month through the selected date).
     - **Previous Month** report (entire preceding calendar month, not rolling 30 days).
   - Select a date with no readings to show the friendly empty state.

7. **Brief Additional Feature & Closing (2:20 – 2:40)**
   - Briefly toggle **Dark** mode in the header and show the responsive mobile view / navigation drawer.
   - Log out cleanly and mention the automated test suite (`96/96` passing across backend, live PostgreSQL, security isolation, and React Testing Library).
