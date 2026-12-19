import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { closePool, getPool } from '../src/config/db.js';
import { loadEnv } from '../src/config/env.js';
import { JWT_AUDIENCE, JWT_ISSUER } from '../src/utils/jwt.js';

const RUN_DB_TESTS = process.env.RUN_DB_INTEGRATION_TESTS === 'true';

let pool = null;
let server = null;
let baseUrl = '';
let jwtSecret = '';
const createdEmails = [];

async function registerAndLogin(name, email, password) {
  createdEmails.push(email);
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  assert.equal(regRes.status, 201);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200);
  return loginRes.json();
}

describe(
  'Phase 2.7.7 Cross-Account API Authorization & Data Isolation Verification',
  { skip: !RUN_DB_TESTS && 'Set RUN_DB_INTEGRATION_TESTS=true to run live DB security tests' },
  () => {
    let accountA;
    let accountB;
    let aMorningReading;
    let aLunchReading;

    before(async () => {
      const runtimeEnv = loadEnv({ requireDatabaseUrl: true, requireJwtSecret: true });
      jwtSecret = runtimeEnv.jwtSecret;
      pool = getPool();

      const app = createApp({
        authOptions: {
          registerLimiterOptions: { limit: 100 },
          loginLimiterOptions: { limit: 100 },
        },
      });
      server = app.listen(0);
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      const suffix = crypto.randomUUID();
      accountA = await registerAndLogin('Account A', `sec.a.${suffix}@example.com`, 'SecPassA#2026');
      accountB = await registerAndLogin('Account B', `sec.b.${suffix}@example.com`, 'SecPassB#2026');

      // Seed Account A with 2 readings (matching manual observation: A=2, B=0)
      const r1 = await fetch(`${baseUrl}/api/readings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountA.token}`,
        },
        body: JSON.stringify({
          reading_date: '2026-12-10',
          time_slot: 'morning_fasting',
          glucose_value: 98,
        }),
      });
      assert.equal(r1.status, 201);
      aMorningReading = (await r1.json()).reading;

      const r2 = await fetch(`${baseUrl}/api/readings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountA.token}`,
        },
        body: JSON.stringify({
          reading_date: '2026-11-15',
          time_slot: 'after_lunch',
          glucose_value: 142,
        }),
      });
      assert.equal(r2.status, 201);
      aLunchReading = (await r2.json()).reading;
    });

    after(async () => {
      try {
        if (pool && createdEmails.length > 0) {
          await pool.query('DELETE FROM public.users WHERE email = ANY($1::text[])', [
            createdEmails,
          ]);
        }
      } finally {
        if (server) {
          await new Promise((resolve) => server.close(resolve));
        }
        await closePool();
      }
    });

    it('rejects missing, invalid, and expired tokens across reading and report endpoints', async () => {
      const expiredToken = jwt.sign({}, jwtSecret, {
        algorithm: 'HS256',
        subject: accountA.user.id,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expiresIn: -30,
      });

      const endpoints = [
        '/api/readings',
        `/api/readings/${aMorningReading.id}`,
        '/api/reports/daily?date=2026-12-10',
        '/api/reports/month-to-date?date=2026-12-10',
        '/api/reports/previous-month?date=2026-12-10',
      ];

      for (const ep of endpoints) {
        assert.equal((await fetch(`${baseUrl}${ep}`)).status, 401);
        assert.equal(
          (
            await fetch(`${baseUrl}${ep}`, {
              headers: { Authorization: 'Bearer invalid.jwt.token' },
            })
          ).status,
          401
        );
        assert.equal(
          (
            await fetch(`${baseUrl}${ep}`, {
              headers: { Authorization: `Bearer ${expiredToken}` },
            })
          ).status,
          401
        );
      }
    });

    it('enforces read isolation and blocks query parameter user_id manipulation', async () => {
      // Owner baseline
      const listA = await fetch(`${baseUrl}/api/readings`, {
        headers: { Authorization: `Bearer ${accountA.token}` },
      });
      assert.equal(listA.status, 200);
      assert.equal((await listA.json()).readings.length, 2);

      const getOwned = await fetch(`${baseUrl}/api/readings/${aMorningReading.id}`, {
        headers: { Authorization: `Bearer ${accountA.token}` },
      });
      assert.equal(getOwned.status, 200);

      // Account B sees 0 readings
      const listB = await fetch(`${baseUrl}/api/readings`, {
        headers: { Authorization: `Bearer ${accountB.token}` },
      });
      assert.equal(listB.status, 200);
      assert.equal((await listB.json()).readings.length, 0);

      // Cross-account GET by ID -> 404
      const crossGet = await fetch(`${baseUrl}/api/readings/${aMorningReading.id}`, {
        headers: { Authorization: `Bearer ${accountB.token}` },
      });
      assert.equal(crossGet.status, 404);

      // Query parameter manipulation -> 400
      for (const badParam of [`user_id=${accountA.user.id}`, `userId=${accountA.user.id}`]) {
        const res = await fetch(`${baseUrl}/api/readings?${badParam}`, {
          headers: { Authorization: `Bearer ${accountB.token}` },
        });
        assert.equal(res.status, 400);
      }
    });

    it('prevents cross-account create spoofing and enforces concurrent unique daily-slot constraint', async () => {
      const spoofCreate = await fetch(`${baseUrl}/api/readings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountB.token}`,
        },
        body: JSON.stringify({
          reading_date: '2026-12-10',
          time_slot: 'after_dinner',
          glucose_value: 250,
          user_id: accountA.user.id,
        }),
      });
      assert.equal(spoofCreate.status, 400);

      // Account B can create its own reading on the same date & slot as Account A
      const bCreate = await fetch(`${baseUrl}/api/readings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountB.token}`,
        },
        body: JSON.stringify({
          reading_date: '2026-12-10',
          time_slot: 'morning_fasting',
          glucose_value: 210,
        }),
      });
      assert.equal(bCreate.status, 201);

      // Concurrent duplicate slot creation by Account A -> [201, 409]
      const [c1, c2] = await Promise.all([
        fetch(`${baseUrl}/api/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accountA.token}`,
          },
          body: JSON.stringify({
            reading_date: '2026-12-10',
            time_slot: 'after_dinner',
            glucose_value: 120,
          }),
        }),
        fetch(`${baseUrl}/api/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accountA.token}`,
          },
          body: JSON.stringify({
            reading_date: '2026-12-10',
            time_slot: 'after_dinner',
            glucose_value: 125,
          }),
        }),
      ]);
      assert.deepEqual([c1.status, c2.status].sort((a, b) => a - b), [201, 409]);
    });

    it('blocks cross-account PATCH and DELETE while preserving owner CRUD', async () => {
      // Account B cannot PATCH Account A's reading
      const crossPatch = await fetch(`${baseUrl}/api/readings/${aMorningReading.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountB.token}`,
        },
        body: JSON.stringify({ glucose_value: 555 }),
      });
      assert.equal(crossPatch.status, 404);

      // Verify Account A's reading is unchanged in DB
      const dbCheck1 = await pool.query(
        'SELECT glucose_value FROM public.glucose_readings WHERE id = $1 AND user_id = $2',
        [aMorningReading.id, accountA.user.id]
      );
      assert.equal(dbCheck1.rows[0].glucose_value, 98);

      // Account A CAN update its own reading
      const ownerPatch = await fetch(`${baseUrl}/api/readings/${aMorningReading.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accountA.token}`,
        },
        body: JSON.stringify({ glucose_value: 104 }),
      });
      assert.equal(ownerPatch.status, 200);

      // Account B cannot DELETE Account A's reading
      const crossDel = await fetch(`${baseUrl}/api/readings/${aLunchReading.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accountB.token}` },
      });
      assert.equal(crossDel.status, 404);

      // Verify Account A's reading still exists in DB
      const dbCheck2 = await pool.query(
        'SELECT id FROM public.glucose_readings WHERE id = $1 AND user_id = $2',
        [aLunchReading.id, accountA.user.id]
      );
      assert.equal(dbCheck2.rows.length, 1);

      // Account A CAN delete its own reading
      const ownerDel = await fetch(`${baseUrl}/api/readings/${aLunchReading.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accountA.token}` },
      });
      assert.equal(ownerDel.status, 204);
    });

    it('enforces report isolation across daily, month-to-date, and previous-month endpoints', async () => {
      // Account B has 1 reading on 2026-12-10 (210) and 0 in Nov 2026; Account A has 98->104 & after_dinner (120/125)
      const bDaily = await (
        await fetch(`${baseUrl}/api/reports/daily?date=2026-12-10`, {
          headers: { Authorization: `Bearer ${accountB.token}` },
        })
      ).json();
      assert.deepEqual(bDaily.summary, { highest: 210, lowest: 210, average: 210, count: 1 });

      const bMtd = await (
        await fetch(`${baseUrl}/api/reports/month-to-date?date=2026-12-10`, {
          headers: { Authorization: `Bearer ${accountB.token}` },
        })
      ).json();
      assert.deepEqual(bMtd.summary, { highest: 210, lowest: 210, average: 210, count: 1 });

      const bPrev = await (
        await fetch(`${baseUrl}/api/reports/previous-month?date=2026-12-10`, {
          headers: { Authorization: `Bearer ${accountB.token}` },
        })
      ).json();
      assert.deepEqual(bPrev.summary, { highest: null, lowest: null, average: null, count: 0 });

      // Manipulating user_id on all 3 report endpoints -> 400
      for (const ep of ['daily', 'month-to-date', 'previous-month']) {
        const res = await fetch(
          `${baseUrl}/api/reports/${ep}?date=2026-12-10&user_id=${accountA.user.id}`,
          { headers: { Authorization: `Bearer ${accountB.token}` } }
        );
        assert.equal(res.status, 400);
      }
    });

    it('verifies PostgreSQL RLS and direct role restrictions remain intact', async () => {
      const privs = await pool.query(`
        SELECT t AS table_name, r AS role_name, p AS privilege
        FROM unnest(ARRAY['public.users', 'public.glucose_readings', 'public.schema_migrations']) AS t
        CROSS JOIN unnest(ARRAY['public', 'anon', 'authenticated']) AS r
        CROSS JOIN unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) AS p
        WHERE has_table_privilege(r, t, p) = true
      `);
      assert.equal(privs.rows.length, 0);

      const rls = await pool.query(`
        SELECT relname, relrowsecurity
        FROM pg_class
        WHERE relnamespace = 'public'::regnamespace
          AND relname IN ('users', 'glucose_readings', 'schema_migrations')
      `);
      assert.equal(rls.rows.length, 3);
      for (const row of rls.rows) {
        assert.equal(row.relrowsecurity, true);
      }
    });

    it('preserves existing glucose readings when linking Google and blocks concurrent duplicate google_sub', async () => {
      const sharedSub = `g-sub-live-${Date.now()}`;
      const beforeCount = await pool.query(
        'SELECT COUNT(*)::int AS cnt FROM public.glucose_readings WHERE user_id = $1',
        [accountA.user.id]
      );
      assert.ok(beforeCount.rows[0].cnt >= 1);

      // Concurrent attempt to bind the same google_sub to both Account A and Account B
      const results = await Promise.allSettled([
        pool.query('UPDATE public.users SET google_sub = $1 WHERE id = $2 RETURNING id', [
          sharedSub,
          accountA.user.id,
        ]),
        pool.query('UPDATE public.users SET google_sub = $1 WHERE id = $2 RETURNING id', [
          sharedSub,
          accountB.user.id,
        ]),
      ]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');
      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);
      assert.equal(rejected[0].reason.code, '23505');
      assert.equal(rejected[0].reason.constraint, 'users_google_sub_unique');

      const afterCount = await pool.query(
        'SELECT COUNT(*)::int AS cnt FROM public.glucose_readings WHERE user_id = $1',
        [accountA.user.id]
      );
      assert.equal(afterCount.rows[0].cnt, beforeCount.rows[0].cnt);
    });
  }
);
