import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { closePool, getPool } from '../src/config/db.js';
import { loadEnv } from '../src/config/env.js';
import { EMPTY_REPORT_MESSAGE } from '../src/schemas/report.schema.js';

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
  return loginRes.json();
}

async function seedReading(token, readingDate, timeSlot, glucoseValue) {
  const res = await fetch(`${baseUrl}/api/readings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      reading_date: readingDate,
      time_slot: timeSlot,
      glucose_value: glucoseValue,
    }),
  });
  assert.equal(res.status, 201);
  return (await res.json()).reading;
}

describe(
  'GluSync Phase 5 Live PostgreSQL Reports Integration Tests',
  { skip: !RUN_DB_TESTS && 'Set RUN_DB_INTEGRATION_TESTS=true to run live DB integration tests' },
  () => {
    let userA;
    let userB;
    let userEmpty;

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
      userA = await registerAndLogin('Rep User A', `rep.a.${suffix}@example.com`, 'RepPassA#2026');
      userB = await registerAndLogin('Rep User B', `rep.b.${suffix}@example.com`, 'RepPassB#2026');
      userEmpty = await registerAndLogin('Rep User Empty', `rep.e.${suffix}@example.com`, 'RepPassE#2026');

      // Exact 12-row dataset for User A
      const userAData = [
        ['2026-08-31', 'morning_fasting', 500],
        ['2026-09-01', 'morning_fasting', 80],
        ['2026-09-15', 'after_lunch', 120],
        ['2026-09-30', 'after_dinner', 160],
        ['2026-10-01', 'morning_fasting', 90],
        ['2026-10-10', 'after_breakfast', 130],
        ['2026-10-15', 'after_dinner', 110],
        ['2026-10-15', 'morning_fasting', 100],
        ['2026-10-15', 'after_lunch', 150],
        ['2026-10-15', 'after_breakfast', 140],
        ['2026-10-16', 'morning_fasting', 400],
        ['2026-11-01', 'morning_fasting', 450],
      ];
      for (const [d, s, v] of userAData) {
        await seedReading(userA.token, d, s, v);
      }

      // Overlapping User B readings
      await seedReading(userB.token, '2026-10-15', 'morning_fasting', 600);
      await seedReading(userB.token, '2026-09-15', 'after_lunch', 600);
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

    it('computes daily, month-to-date, and previous-month reports with strict ownership isolation', async () => {
      const headers = { Authorization: `Bearer ${userA.token}` };

      const daily = await (
        await fetch(`${baseUrl}/api/reports/daily?date=2026-10-15`, { headers })
      ).json();
      assert.deepEqual(daily.summary, { highest: 150, lowest: 100, average: 125, count: 4 });
      assert.deepEqual(
        daily.readings.map((r) => r.time_slot),
        ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner']
      );

      const mtd = await (
        await fetch(`${baseUrl}/api/reports/month-to-date?date=2026-10-15`, { headers })
      ).json();
      assert.deepEqual(mtd.summary, { highest: 150, lowest: 90, average: 120, count: 6 });

      const prev = await (
        await fetch(`${baseUrl}/api/reports/previous-month?date=2026-10-15`, { headers })
      ).json();
      assert.deepEqual(prev.period, { startDate: '2026-09-01', endDate: '2026-09-30' });
      assert.deepEqual(prev.summary, { highest: 160, lowest: 80, average: 120, count: 3 });

      // User B sees only their own 600s
      const userBDaily = await (
        await fetch(`${baseUrl}/api/reports/daily?date=2026-10-15`, {
          headers: { Authorization: `Bearer ${userB.token}` },
        })
      ).json();
      assert.deepEqual(userBDaily.summary, { highest: 600, lowest: 600, average: 600, count: 1 });

      // Empty user sees 200 + null stats + count 0 even when User A & B have readings
      for (const ep of ['daily', 'month-to-date', 'previous-month']) {
        const res = await fetch(`${baseUrl}/api/reports/${ep}?date=2026-10-15`, {
          headers: { Authorization: `Bearer ${userEmpty.token}` },
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.deepEqual(body.summary, { highest: null, lowest: null, average: null, count: 0 });
        assert.equal(body.message, EMPTY_REPORT_MESSAGE);
        if (ep === 'daily') {
          assert.deepEqual(body.readings, []);
        }
      }
    });

    it('verifies weighted averages, PostgreSQL rounding, calendar transitions, and CRUD-to-report updates', async () => {
      const suffix = crypto.randomUUID();
      const userW = await registerAndLogin('Weighted User', `rep.w.${suffix}@example.com`, 'RepPassW#2026');
      const headers = { Authorization: `Bearer ${userW.token}` };

      // Weighted average: Day 1 = 100, Day 2 = 200, 200, 200 -> (700/4) = 175.0
      await seedReading(userW.token, '2026-04-01', 'morning_fasting', 100);
      await seedReading(userW.token, '2026-04-02', 'morning_fasting', 200);
      await seedReading(userW.token, '2026-04-02', 'after_breakfast', 200);
      await seedReading(userW.token, '2026-04-02', 'after_lunch', 200);

      const weightedRes = await (
        await fetch(`${baseUrl}/api/reports/month-to-date?date=2026-04-15`, { headers })
      ).json();
      assert.equal(weightedRes.summary.average, 175);

      // Rounding: 100, 120, 150 -> 123.3; 100, 100, 100, 101 -> 100.3; 100, 120, 140, 160 -> 130.0; 100, 101, 101 -> 100.7
      await seedReading(userW.token, '2025-02-28', 'morning_fasting', 100);
      await seedReading(userW.token, '2025-02-28', 'after_breakfast', 120);
      await seedReading(userW.token, '2025-02-28', 'after_lunch', 150);
      const round1 = await (
        await fetch(`${baseUrl}/api/reports/previous-month?date=2025-03-10`, { headers })
      ).json();
      assert.equal(round1.summary.average, 123.3);
      assert.deepEqual(round1.period, { startDate: '2025-02-01', endDate: '2025-02-28' });

      await seedReading(userW.token, '2024-02-29', 'morning_fasting', 100);
      await seedReading(userW.token, '2024-02-29', 'after_breakfast', 100);
      await seedReading(userW.token, '2024-02-29', 'after_lunch', 100);
      await seedReading(userW.token, '2024-02-29', 'after_dinner', 101);
      const round2 = await (
        await fetch(`${baseUrl}/api/reports/previous-month?date=2024-03-10`, { headers })
      ).json();
      assert.equal(round2.summary.average, 100.3);
      assert.deepEqual(round2.period, { startDate: '2024-02-01', endDate: '2024-02-29' });

      // 100, 120, 140, 160 -> 130.0
      await seedReading(userW.token, '2026-06-01', 'morning_fasting', 100);
      await seedReading(userW.token, '2026-06-01', 'after_breakfast', 120);
      await seedReading(userW.token, '2026-06-01', 'after_lunch', 140);
      await seedReading(userW.token, '2026-06-01', 'after_dinner', 160);
      const evenAvg = await (
        await fetch(`${baseUrl}/api/reports/daily?date=2026-06-01`, { headers })
      ).json();
      assert.deepEqual(evenAvg.summary, { highest: 160, lowest: 100, average: 130, count: 4 });

      // 100, 101, 101 -> 100.7
      await seedReading(userW.token, '2026-06-02', 'morning_fasting', 100);
      await seedReading(userW.token, '2026-06-02', 'after_breakfast', 101);
      await seedReading(userW.token, '2026-06-02', 'after_lunch', 101);
      const decAvg = await (
        await fetch(`${baseUrl}/api/reports/daily?date=2026-06-02`, { headers })
      ).json();
      assert.deepEqual(decAvg.summary, { highest: 101, lowest: 100, average: 100.7, count: 3 });

      // January -> December transition + CRUD-to-report lifecycle
      const janReading = await seedReading(userW.token, '2025-12-31', 'morning_fasting', 110);
      const prevJan = await (
        await fetch(`${baseUrl}/api/reports/previous-month?date=2026-01-15`, { headers })
      ).json();
      assert.deepEqual(prevJan.period, { startDate: '2025-12-01', endDate: '2025-12-31' });
      assert.equal(prevJan.summary.count, 1);

      // Update value -> reflected immediately
      await fetch(`${baseUrl}/api/readings/${janReading.id}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ glucose_value: 150 }),
      });
      const afterPatchVal = await (
        await fetch(`${baseUrl}/api/reports/daily?date=2025-12-31`, { headers })
      ).json();
      assert.equal(afterPatchVal.summary.highest, 150);

      // Move reading to 2026-01-05 -> Dec 31 empty, Jan 5 updated
      await fetch(`${baseUrl}/api/readings/${janReading.id}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reading_date: '2026-01-05' }),
      });
      const decEmpty = await (
        await fetch(`${baseUrl}/api/reports/daily?date=2025-12-31`, { headers })
      ).json();
      assert.equal(decEmpty.summary.count, 0);
      const janMtd = await (
        await fetch(`${baseUrl}/api/reports/month-to-date?date=2026-01-15`, { headers })
      ).json();
      assert.equal(janMtd.summary.count, 1);

      // Delete -> reflected immediately
      await fetch(`${baseUrl}/api/readings/${janReading.id}`, {
        method: 'DELETE',
        headers,
      });
      const janAfterDel = await (
        await fetch(`${baseUrl}/api/reports/month-to-date?date=2026-01-15`, { headers })
      ).json();
      assert.equal(janAfterDel.summary.count, 0);
    });

    it('maintains daily snapshot consistency under concurrent updates and report reads', async () => {
      const targetDate = '2026-07-07';
      const r1 = await seedReading(userEmpty.token, targetDate, 'morning_fasting', 90);
      await seedReading(userEmpty.token, targetDate, 'after_lunch', 130);

      const headers = { Authorization: `Bearer ${userEmpty.token}` };
      const results = await Promise.all([
        fetch(`${baseUrl}/api/readings/${r1.id}`, {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ glucose_value: 110 }),
        }),
        fetch(`${baseUrl}/api/reports/daily?date=${targetDate}`, { headers }),
        fetch(`${baseUrl}/api/reports/daily?date=${targetDate}`, { headers }),
      ]);

      for (const reportRes of results.slice(1)) {
        assert.equal(reportRes.status, 200);
        const body = await reportRes.json();
        assert.equal(body.summary.count, body.readings.length);
        const values = body.readings.map((r) => r.glucose_value);
        assert.equal(body.summary.highest, Math.max(...values));
        assert.equal(body.summary.lowest, Math.min(...values));
        const expectedAvg = Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
        assert.equal(body.summary.average, expectedAvg);
      }
    });
  }
);
