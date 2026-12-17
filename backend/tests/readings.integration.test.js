import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { closePool, getPool } from '../src/config/db.js';
import { loadEnv } from '../src/config/env.js';
import { getTodayInTimezone } from '../src/utils/date.js';

const RUN_DB_TESTS = process.env.RUN_DB_INTEGRATION_TESTS === 'true';

let pool = null;
let server = null;
let baseUrl = '';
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
  const { token, user } = await loginRes.json();
  return { token, user };
}

describe(
  'GluSync Phase 4 Live Readings Integration & Concurrency Tests',
  { skip: !RUN_DB_TESTS && 'Set RUN_DB_INTEGRATION_TESTS=true to run live DB integration tests' },
  () => {
    let userA;
    let userB;
    const todayIst = getTodayInTimezone('Asia/Kolkata');

    before(async () => {
      loadEnv({ requireDatabaseUrl: true, requireJwtSecret: true });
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
      userA = await registerAndLogin('Int User A', `int.a.${suffix}@example.com`, 'IntPassA#2026');
      userB = await registerAndLogin('Int User B', `int.b.${suffix}@example.com`, 'IntPassB#2026');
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

    it('verifies full CRUD lifecycle, constraints, date filtering, and two-user ownership isolation', async () => {
      // Create reading
      const createRes = await fetch(`${baseUrl}/api/readings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({
          reading_date: todayIst,
          time_slot: 'morning_fasting',
          glucose_value: 98,
        }),
      });
      assert.equal(createRes.status, 201);
      const { reading } = await createRes.json();

      // Retrieve individual owned reading
      const getRes = await fetch(`${baseUrl}/api/readings/${reading.id}`, {
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(getRes.status, 200);

      // Update glucose value
      const patchVal = await fetch(`${baseUrl}/api/readings/${reading.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({ glucose_value: 105 }),
      });
      assert.equal(patchVal.status, 200);
      const patchedBody = await patchVal.json();
      assert.ok(new Date(patchedBody.reading.updated_at) >= new Date(reading.updated_at));

      // Update slot
      const patchSlot = await fetch(`${baseUrl}/api/readings/${reading.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({ time_slot: 'after_breakfast' }),
      });
      assert.equal(patchSlot.status, 200);

      // Same date & slot allowed for User B
      const userBCreate = await fetch(`${baseUrl}/api/readings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userB.token}`,
        },
        body: JSON.stringify({
          reading_date: todayIst,
          time_slot: 'after_breakfast',
          glucose_value: 132,
        }),
      });
      assert.equal(userBCreate.status, 201);
      const userBReading = (await userBCreate.json()).reading;

      // Cross-user read, update, delete -> 404, User B data intact
      assert.equal(
        (
          await fetch(`${baseUrl}/api/readings/${userBReading.id}`, {
            headers: { Authorization: `Bearer ${userA.token}` },
          })
        ).status,
        404
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/readings/${userBReading.id}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${userA.token}`,
            },
            body: JSON.stringify({ glucose_value: 500 }),
          })
        ).status,
        404
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/readings/${userBReading.id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${userA.token}` },
          })
        ).status,
        404
      );

      // User A cannot assign user_id to User B
      const assignRes = await fetch(`${baseUrl}/api/readings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({
          reading_date: todayIst,
          time_slot: 'after_lunch',
          glucose_value: 140,
          user_id: userB.user.id,
        }),
      });
      assert.equal(assignRes.status, 400);

      // Verify User B's reading is unchanged
      const userBCheck = await fetch(`${baseUrl}/api/readings/${userBReading.id}`, {
        headers: { Authorization: `Bearer ${userB.token}` },
      });
      assert.equal(userBCheck.status, 200);
      assert.equal((await userBCheck.json()).reading.glucose_value, 132);

      // Delete User A's reading -> 204, then reuse slot -> 201
      const delRes = await fetch(`${baseUrl}/api/readings/${reading.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(delRes.status, 204);

      const reuseRes = await fetch(`${baseUrl}/api/readings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userA.token}`,
        },
        body: JSON.stringify({
          reading_date: todayIst,
          time_slot: 'after_breakfast',
          glucose_value: 120,
        }),
      });
      assert.equal(reuseRes.status, 201);

      // Filter by date
      const filterRes = await fetch(`${baseUrl}/api/readings?date=${todayIst}`, {
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(filterRes.status, 200);
      assert.equal((await filterRes.json()).readings.length, 1);
    });

    it('enforces concurrent creates, 4th-slot race, concurrent slot updates, and concurrent partial updates', async () => {
      const raceDate1 = '2026-12-01';
      const raceDate2 = '2026-12-02';

      // 1. Two simultaneous creates for same user/date/slot
      const [c1, c2] = await Promise.all([
        fetch(`${baseUrl}/api/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ reading_date: raceDate1, time_slot: 'morning_fasting', glucose_value: 91 }),
        }),
        fetch(`${baseUrl}/api/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ reading_date: raceDate1, time_slot: 'morning_fasting', glucose_value: 92 }),
        }),
      ]);
      const statuses1 = [c1.status, c2.status].sort((a, b) => a - b);
      assert.deepEqual(statuses1, [201, 409]);

      // 2. Concurrent attempts to fill the last (4th) available daily slot
      for (const slot of ['after_breakfast', 'after_lunch']) {
        const r = await fetch(`${baseUrl}/api/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ reading_date: raceDate1, time_slot: slot, glucose_value: 130 }),
        });
        assert.equal(r.status, 201);
      }

      const [f1, f2] = await Promise.all([
        fetch(`${baseUrl}/api/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ reading_date: raceDate1, time_slot: 'after_dinner', glucose_value: 121 }),
        }),
        fetch(`${baseUrl}/api/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ reading_date: raceDate1, time_slot: 'after_dinner', glucose_value: 122 }),
        }),
      ]);
      assert.deepEqual([f1.status, f2.status].sort((a, b) => a - b), [201, 409]);

      const countRes = await pool.query(
        `SELECT COUNT(*)::int AS cnt FROM public.glucose_readings WHERE user_id = $1 AND reading_date = $2`,
        [userA.user.id, raceDate1]
      );
      assert.equal(countRes.rows[0].cnt, 4);

      // 3. Concurrent updates targeting the same slot on raceDate2
      const rA = await (
        await fetch(`${baseUrl}/api/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ reading_date: raceDate2, time_slot: 'morning_fasting', glucose_value: 95 }),
        })
      ).json();
      const rB = await (
        await fetch(`${baseUrl}/api/readings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ reading_date: raceDate2, time_slot: 'after_breakfast', glucose_value: 140 }),
        })
      ).json();

      const [u1, u2] = await Promise.all([
        fetch(`${baseUrl}/api/readings/${rA.reading.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ time_slot: 'after_lunch' }),
        }),
        fetch(`${baseUrl}/api/readings/${rB.reading.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ time_slot: 'after_lunch' }),
        }),
      ]);
      assert.deepEqual([u1.status, u2.status].sort((a, b) => a - b), [200, 409]);

      // 4. Concurrent partial updates to different fields (glucose_value vs time_slot)
      const winnerId = u1.status === 200 ? rA.reading.id : rB.reading.id;
      const [p1, p2] = await Promise.all([
        fetch(`${baseUrl}/api/readings/${winnerId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ glucose_value: 165 }),
        }),
        fetch(`${baseUrl}/api/readings/${winnerId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userA.token}`,
          },
          body: JSON.stringify({ time_slot: 'after_dinner' }),
        }),
      ]);
      assert.equal(p1.status, 200);
      assert.equal(p2.status, 200);

      const finalCheck = await (
        await fetch(`${baseUrl}/api/readings/${winnerId}`, {
          headers: { Authorization: `Bearer ${userA.token}` },
        })
      ).json();
      assert.equal(finalCheck.reading.glucose_value, 165);
      assert.equal(finalCheck.reading.time_slot, 'after_dinner');
    });
  }
);
