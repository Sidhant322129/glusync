# GluSync — Authentication Architecture & Security Guide

**Application:** GluSync (*Stay in sync with your health.*)  
**Phase:** Phase 3 — Authentication, JWT Security, and Demo Seed  

> **Disclaimer:** GluSync is a hiring-assignment demonstration application, not a clinically validated medical system.

---

## 1. Authentication Architecture

```mermaid
sequenceDiagram
    participant C as Client (React)
    participant RL as Rate Limiter
    participant V as Zod Validator
    participant S as Auth Service
    participant DB as Supabase PostgreSQL

    C->>RL: POST /api/auth/register
    RL->>V: 5 req / 15 min per IP
    V->>S: Validated { name, email, password }
    S->>S: bcrypt.hash(password, BCRYPT_ROUNDS=12)
    S->>DB: INSERT INTO public.users ($1, $2, $3)
    DB-->>S: User row (no password_hash)
    S-->>C: 201 { user }

    C->>RL: POST /api/auth/login
    RL->>V: 10 req / 15 min per IP
    V->>S: Validated { email, password }
    S->>DB: SELECT ... FROM public.users WHERE email = $1
    S->>S: bcrypt.compare (or dummy compare if missing)
    S->>S: Sign HS256 JWT (sub=user.id, iss, aud, exp)
    S-->>C: 200 { token, user }

    C->>S: GET /api/auth/me (Authorization: Bearer <token>)
    S->>S: jwt.verify (HS256, iss, aud, exp, UUID sub)
    S->>DB: SELECT ... FROM public.users WHERE id = $1
    S-->>C: 200 { user }
```

---

## 2. Password Hashing & Validation

- **Hashing:** Native `bcrypt` with configurable cost factor `BCRYPT_ROUNDS` (default `12`, validated range `10–14` in non-test environments).
- **Validation (`backend/src/schemas/auth.schema.js`):**
  - `name`: trimmed, non-blank, `1–100` characters.
  - `email`: trimmed, lowercased, valid email format, max `254` characters.
  - `password`: minimum `8` characters, maximum `72` UTF-8 bytes (`Buffer.byteLength(val, 'utf8') <= 72`) to match bcrypt's input limit without silently trimming or truncating.
  - `.strict()` rejects unexpected request fields with HTTP `400`.
- **Timing Protection:** Login executes a dummy `bcrypt.compare` when an email is not found and returns an identical `401` message (`"Invalid email or password."`).

---

## 3. JWT Signing & Verification

- **Algorithm:** `HS256` only (`algorithms: ['HS256']`).
- **Claims:** `sub` (authenticated user UUID), `iss` (`glusync-api`), `aud` (`glusync-client`), `iat`, and `exp` (default `1h` via `JWT_EXPIRES_IN`).
- **Payload Hygiene:** No passwords, password hashes, glucose readings, or sensitive data are stored in the JWT payload.
- **Middleware (`backend/src/middleware/auth.middleware.js`):** Extracts `Bearer <token>`, verifies signature and claims via `jsonwebtoken.verify`, validates UUID `sub` and numeric `exp`, and sets `req.user = { id }`.

---

## 4. API Endpoints

### `POST /api/auth/register`
- **Rate Limit:** 5 requests per IP per 15 minutes (`429` on exceed).
- **Request:**
  ```json
  {
    "name": "Jane Doe",
    "email": "jane@example.com",
    "password": "StrongPassword#2026"
  }
  ```
- **Responses:** `201` `{ "user": { "id", "name", "email", "createdAt", "updatedAt" } }`, `400` validation error, `409` duplicate email, `429` rate limit.

### `POST /api/auth/login`
- **Rate Limit:** 10 requests per IP per 15 minutes (`429` on exceed).
- **Request:**
  ```json
  {
    "email": "jane@example.com",
    "password": "StrongPassword#2026"
  }
  ```
- **Responses:** `200` `{ "token": "<jwt>", "user": { ... } }`, `400` validation error, `401` `"Invalid email or password."`, `429` rate limit.

### `GET /api/auth/me`
- **Headers:** `Authorization: Bearer <token>`
- **Responses:** `200` `{ "user": { "id", "name", "email", "createdAt", "updatedAt" } }`, `401` `"Authentication required."`.

---

## 5. Demo Seed Instructions

Run the idempotent demo seed script (development / explicitly authorized evaluation databases only):

```powershell
cd backend
npm run db:seed
```

**Fictional Demo Credentials:**
- **Name:** `GluSync Demo`
- **Email:** `demo@example.com`
- **Password:** `GluSyncDemo@2026`

---

## 6. Phase 4 Ownership Enforcement & Limitations

- **Ownership Enforcement:** Authentication establishes `req.user.id`, which is **not** sufficient for authorization on its own. Every Phase 4 glucose reading query (`SELECT`, `UPDATE`, `DELETE`) must enforce ownership using `WHERE user_id = $1` bound to `req.user.id`.
- **Current Limitations:** No refresh tokens, session tables, or token revocation lists are implemented in Phase 3; tokens remain valid until `exp`.
