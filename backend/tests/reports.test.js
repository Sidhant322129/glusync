import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { EMPTY_REPORT_MESSAGE } from '../src/schemas/report.schema.js';
import { getReportDateRange, getTodayInTimezone } from '../src/utils/date.js';
import { JWT_AUDIENCE, JWT_ISSUER, signAccessToken } from '../src/utils/jwt.js';

const TEST_JWT_SECRET = 'test-secret-key-with-at-least-32-bytes-of-entropy-123456';
const SLOT_ORDER = {
  morning_fasting: 1,
  after_breakfast: 2,
  after_lunch: 3,
  after_dinner: 4,
};

function createMockReportsDb(initialRows = []) {
  const rows = [...initialRows];

  async function queryFn(sql, params = []) {
    const norm = sql.replace(/\s+/g, ' ').trim();

    if (norm.startsWith('WITH daily_readings AS')) {
      const [userId, targetDate] = params;
      const matched = rows
        .filter((r) => r.user_id === userId && r.reading_date === targetDate)
        .sort((a, b) => SLOT_ORDER[a.time_slot] - SLOT_ORDER[b.time_slot]);

      if (matched.length === 0) {
        return {
          rows: [{ highest: null, lowest: null, average: null, count: '0', readings: [] }],
        };
      }

      const values = matched.map((r) => r.glucose_value);
      const sum = values.reduce((acc, v) => acc + v, 0);
      const avg = (Math.round((sum / values.length) * 10) / 10).toFixed(1);

      return {
        rows: [
          {
            highest: Math.max(...values),
            lowest: Math.min(...values),
            average: avg,
            count: String(matched.length),
            readings: matched.map((r) => ({
              id: r.id,
              reading_date: r.reading_date,
              time_slot: r.time_slot,
              glucose_value: r.glucose_value,
            })),
          },
        ],
      };
    }

    if (norm.includes('BETWEEN $2::date AND $3::date')) {
      const [userId, startDate, endDate] = params;
      const matched = rows.filter(
        (r) =>
          r.user_id === userId &&
          r.reading_date >= startDate &&
          r.reading_date <= endDate
      );

      if (matched.length === 0) {
        return { rows: [{ highest: null, lowest: null, average: null, count: '0' }] };
      }

      const values = matched.map((r) => r.glucose_value);
      const sum = values.reduce((acc, v) => acc + v, 0);
      const avg = (Math.round((sum / values.length) * 10) / 10).toFixed(1);

      return {
        rows: [
          {
            highest: Math.max(...values),
            lowest: Math.min(...values),
            average: avg,
            count: String(matched.length),
          },
        ],
      };
    }

    throw new Error(`Unexpected SQL in mock reports DB: ${norm}`);
  }

  return { queryFn, rows };
}

function buildApp({ rows = [], queryFn, referenceIso = '2026-12-17T10:00:00Z' } = {}) {
  const db = queryFn ? { queryFn } : createMockReportsDb(rows);
  const getNow = () => new Date(referenceIso);
  return createApp({
    authOptions: { jwtSecret: TEST_JWT_SECRET },
    reportOptions: { queryFn: db.queryFn, jwtSecret: TEST_JWT_SECRET, getNow },
  });
}

function tokenFor(userId) {
  return signAccessToken(userId, { secret: TEST_JWT_SECRET, expiresIn: '1h' });
}

describe('GluSync Phase 5 Reports Unit & API Tests', () => {
  const userA = crypto.randomUUID();
  const userB = crypto.randomUUID();

  it('requires valid authentication and sets Cache-Control: no-store on all three report endpoints', async () => {
    const app = buildApp();
    const auth = `Bearer ${tokenFor(userA)}`;
    const expired = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      subject: userA,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: -10,
    });
    const tampered = `${tokenFor(userA).split('.').slice(0, 2).join('.')}.bad`;

    for (const path of ['/api/reports/daily', '/api/reports/month-to-date', '/api/reports/previous-month']) {
      assert.equal((await request(app).get(path)).status, 401);
      assert.equal((await request(app).get(path).set('Authorization', 'Bearer bad.jwt.val')).status, 401);
      assert.equal((await request(app).get(path).set('Authorization', `Bearer ${expired}`)).status, 401);
      assert.equal((await request(app).get(path).set('Authorization', `Bearer ${tampered}`)).status, 401);

      const okRes = await request(app).get(path).set('Authorization', auth);
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers['cache-control'], 'no-store');

      const userIdParamRes = await request(app)
        .get(`${path}?user_id=${userB}`)
        .set('Authorization', auth);
      assert.equal(userIdParamRes.status, 400);
    }
  });

  it('validates date query parameters and IST midnight clock boundaries', async () => {
    // 18:29:59Z -> Dec 16 in IST; 18:30:00Z -> Dec 17 in IST
    assert.equal(getTodayInTimezone('Asia/Kolkata', new Date('2026-12-16T18:29:59Z')), '2026-12-16');
    assert.equal(getTodayInTimezone('Asia/Kolkata', new Date('2026-12-16T18:30:00Z')), '2026-12-17');

    const app = buildApp({ referenceIso: '2026-12-16T18:30:00Z' }); // IST = 2026-12-17
    const auth = `Bearer ${tokenFor(userA)}`;

    // Default date -> 2026-12-17 IST
    const defaultRes = await request(app).get('/api/reports/daily').set('Authorization', auth);
    assert.equal(defaultRes.status, 200);
    assert.equal(defaultRes.body.selectedDate, '2026-12-17');

    // Current IST date accepted & historical leap day accepted
    assert.equal(
      (await request(app).get('/api/reports/daily?date=2026-12-17').set('Authorization', auth)).status,
      200
    );
    assert.equal(
      (await request(app).get('/api/reports/daily?date=2024-02-29').set('Authorization', auth)).status,
      200
    );

    // Future IST date -> 400 "Date cannot be in the future."
    const futureRes = await request(app)
      .get('/api/reports/daily?date=2026-12-18')
      .set('Authorization', auth);
    assert.equal(futureRes.status, 400);
    assert.equal(futureRes.body.message, 'Date cannot be in the future.');

    // Empty, malformed, impossible, invalid leap day, repeated, extra param, SQLi -> 400
    for (const badQuery of [
      '?date=',
      '?date=17-12-2026',
      '?date=2026-02-30',
      '?date=2025-02-29',
      '?date=2026-12-17&date=2026-12-16',
      '?date=2026-12-17&extra=1',
      "?date=2026-12-17' OR '1'='1",
    ]) {
      const r = await request(app).get(`/api/reports/daily${badQuery}`).set('Authorization', auth);
      assert.equal(r.status, 400, `Expected 400 for query ${badQuery}`);
    }
  });

  it('calculates exact calendar boundaries across months, leap years, and January transitions', () => {
    const cases = [
      ['2026-12-17', 'daily', '2026-12-17', '2026-12-17'],
      ['2026-12-17', 'month-to-date', '2026-12-01', '2026-12-17'],
      ['2026-12-17', 'previous-month', '2026-11-01', '2026-11-30'],
      ['2026-01-15', 'previous-month', '2025-12-01', '2025-12-31'],
      ['2024-03-15', 'previous-month', '2024-02-01', '2024-02-29'],
      ['2025-03-15', 'previous-month', '2025-02-01', '2025-02-28'],
      ['2026-05-15', 'previous-month', '2026-04-01', '2026-04-30'],
      ['2026-08-15', 'previous-month', '2026-07-01', '2026-07-31'],
      ['2026-10-01', 'month-to-date', '2026-10-01', '2026-10-01'],
      ['2026-10-31', 'month-to-date', '2026-10-01', '2026-10-31'],
      ['2026-10-15', 'previous-month', '2026-09-01', '2026-09-30'],
    ];

    for (const [selectedDate, reportType, expectedStart, expectedEnd] of cases) {
      const range = getReportDateRange(reportType, selectedDate);
      assert.deepEqual(range, { startDate: expectedStart, endDate: expectedEnd });
    }
  });

  it('returns accurate daily, month-to-date, previous-month, and empty reports scoped to user', async () => {
    const sampleRows = [
      // User A
      { id: crypto.randomUUID(), user_id: userA, reading_date: '2026-09-01', time_slot: 'morning_fasting', glucose_value: 80 },
      { id: crypto.randomUUID(), user_id: userA, reading_date: '2026-09-30', time_slot: 'after_dinner', glucose_value: 160 },
      { id: crypto.randomUUID(), user_id: userA, reading_date: '2026-10-01', time_slot: 'morning_fasting', glucose_value: 40 },
      { id: crypto.randomUUID(), user_id: userA, reading_date: '2026-10-15', time_slot: 'after_dinner', glucose_value: 600 },
      { id: crypto.randomUUID(), user_id: userA, reading_date: '2026-10-15', time_slot: 'morning_fasting', glucose_value: 100 },
      { id: crypto.randomUUID(), user_id: userA, reading_date: '2026-10-16', time_slot: 'morning_fasting', glucose_value: 500 },
      // User B (must never leak into User A)
      { id: crypto.randomUUID(), user_id: userB, reading_date: '2026-10-15', time_slot: 'after_lunch', glucose_value: 333 },
    ];

    const app = buildApp({ rows: sampleRows });
    const authA = `Bearer ${tokenFor(userA)}`;

    // Daily 2026-10-15 -> chronological slot order, count === readings.length, no fictional slots
    const daily = await request(app)
      .get('/api/reports/daily?date=2026-10-15')
      .set('Authorization', authA);
    assert.equal(daily.status, 200);
    assert.equal(daily.body.reportType, 'daily');
    assert.deepEqual(daily.body.summary, { highest: 600, lowest: 100, average: 350, count: 2 });
    assert.equal(daily.body.readings.length, 2);
    assert.deepEqual(
      daily.body.readings.map((r) => r.time_slot),
      ['morning_fasting', 'after_dinner']
    );

    // Month-to-date 2026-10-15 -> includes 2026-10-01 (40) & 2026-10-15 (100, 600), excludes Oct 16 & Sept
    const mtd = await request(app)
      .get('/api/reports/month-to-date?date=2026-10-15')
      .set('Authorization', authA);
    assert.equal(mtd.status, 200);
    assert.equal(mtd.body.reportType, 'month-to-date');
    assert.equal(mtd.body.readings, undefined);
    // (40 + 100 + 600) / 3 = 740 / 3 = 246.7
    assert.deepEqual(mtd.body.summary, { highest: 600, lowest: 40, average: 246.7, count: 3 });

    // Previous month for 2026-10-15 -> Sept 1–30 (80, 160)
    const prev = await request(app)
      .get('/api/reports/previous-month?date=2026-10-15')
      .set('Authorization', authA);
    assert.equal(prev.status, 200);
    assert.equal(prev.body.reportType, 'previous-month');
    assert.deepEqual(prev.body.period, { startDate: '2026-09-01', endDate: '2026-09-30' });
    assert.deepEqual(prev.body.summary, { highest: 160, lowest: 80, average: 120, count: 2 });

    // Empty report -> 200, null stats, count 0, friendly message
    const emptyDaily = await request(app)
      .get('/api/reports/daily?date=2026-05-01')
      .set('Authorization', authA);
    assert.equal(emptyDaily.status, 200);
    assert.deepEqual(emptyDaily.body.summary, { highest: null, lowest: null, average: null, count: 0 });
    assert.deepEqual(emptyDaily.body.readings, []);
    assert.equal(emptyDaily.body.message, EMPTY_REPORT_MESSAGE);
  });

  it('sanitizes unexpected database errors without exposing credentials or SQL', async () => {
    const app = buildApp({
      queryFn: async () => {
        throw new Error('ECONNREFUSED postgres://secret:pass@db.internal:5432/glusync');
      },
    });
    const auth = `Bearer ${tokenFor(userA)}`;

    const res = await request(app).get('/api/reports/daily').set('Authorization', auth);
    assert.equal(res.status, 500);
    assert.equal(res.body.message, 'Internal Server Error');
    assert.ok(!JSON.stringify(res.body).includes('secret'));
  });
});
