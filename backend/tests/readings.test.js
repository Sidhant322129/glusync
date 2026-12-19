import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getTodayInTimezone } from '../src/utils/date.js';
import { JWT_AUDIENCE, JWT_ISSUER, signAccessToken } from '../src/utils/jwt.js';

const TEST_JWT_SECRET = 'test-secret-key-with-at-least-32-bytes-of-entropy-123456';
const SLOT_ORDER = {
  morning_fasting: 1,
  after_breakfast: 2,
  after_lunch: 3,
  after_dinner: 4,
};

function createMockReadingsDb() {
  const rows = [];

  async function queryFn(sql, params = []) {
    const norm = sql.replace(/\s+/g, ' ').trim();

    if (norm.startsWith('SELECT id, time_slot FROM public.glucose_readings')) {
      const [userId, readingDate, excludeId] = params;
      return {
        rows: rows
          .filter(
            (r) =>
              r.user_id === userId &&
              r.reading_date === readingDate &&
              (!excludeId || r.id !== excludeId)
          )
          .map((r) => ({ id: r.id, time_slot: r.time_slot })),
      };
    }

    if (norm.startsWith('INSERT INTO public.glucose_readings')) {
      const [userId, readingDate, timeSlot, glucoseValue] = params;
      const dup = rows.find(
        (r) =>
          r.user_id === userId &&
          r.reading_date === readingDate &&
          r.time_slot === timeSlot
      );
      if (dup) {
        const err = new Error('duplicate key value violates unique constraint "readings_unique_daily_slot"');
        err.code = '23505';
        err.constraint = 'readings_unique_daily_slot';
        throw err;
      }
      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        user_id: userId,
        reading_date: readingDate,
        time_slot: timeSlot,
        glucose_value: glucoseValue,
        created_at: now,
        updated_at: now,
      };
      rows.push(row);
      return { rows: [{ ...row }] };
    }

    if (norm.includes('FROM public.glucose_readings WHERE user_id = $1') && norm.includes('ORDER BY')) {
      const [userId, filterDate] = params;
      const filtered = rows
        .filter((r) => r.user_id === userId && (!filterDate || r.reading_date === filterDate))
        .sort((a, b) => {
          if (a.reading_date !== b.reading_date) {
            return b.reading_date.localeCompare(a.reading_date);
          }
          if (SLOT_ORDER[a.time_slot] !== SLOT_ORDER[b.time_slot]) {
            return SLOT_ORDER[a.time_slot] - SLOT_ORDER[b.time_slot];
          }
          return a.id.localeCompare(b.id);
        });
      return { rows: filtered.map((r) => ({ ...r })) };
    }

    if (norm.startsWith('SELECT') && norm.includes('FROM public.glucose_readings WHERE id = $1 AND user_id = $2')) {
      const [id, userId] = params;
      const found = rows.find((r) => r.id === id && r.user_id === userId);
      return { rows: found ? [{ ...found }] : [] };
    }

    if (norm.startsWith('UPDATE public.glucose_readings SET')) {
      const id = params[params.length - 2];
      const userId = params[params.length - 1];
      const idx = rows.findIndex((r) => r.id === id && r.user_id === userId);
      if (idx === -1) return { rows: [] };

      const setMatch = norm.match(/^UPDATE public\.glucose_readings SET (.+) WHERE id =/);
      const assignments = setMatch[1].split(',').map((s) => s.trim());
      const updated = { ...rows[idx] };

      assignments.forEach((assign, i) => {
        const col = assign.split('=')[0].trim();
        updated[col] = params[i];
      });
      updated.updated_at = new Date(Date.now() + 10).toISOString();

      const conflict = rows.find(
        (r) =>
          r.id !== id &&
          r.user_id === userId &&
          r.reading_date === updated.reading_date &&
          r.time_slot === updated.time_slot
      );
      if (conflict) {
        const err = new Error('duplicate key value violates unique constraint "readings_unique_daily_slot"');
        err.code = '23505';
        err.constraint = 'readings_unique_daily_slot';
        throw err;
      }

      rows[idx] = updated;
      return { rows: [{ ...updated }] };
    }

    if (norm.startsWith('DELETE FROM public.glucose_readings WHERE id = $1 AND user_id = $2')) {
      const [id, userId] = params;
      const idx = rows.findIndex((r) => r.id === id && r.user_id === userId);
      if (idx === -1) return { rows: [] };
      const [removed] = rows.splice(idx, 1);
      return { rows: [{ id: removed.id }] };
    }

    throw new Error(`Unexpected SQL in mock readings DB: ${norm}`);
  }

  return { queryFn, rows };
}

function buildApp(customQueryFn) {
  const db = customQueryFn ? { queryFn: customQueryFn } : createMockReadingsDb();
  const app = createApp({
    authOptions: { jwtSecret: TEST_JWT_SECRET },
    readingOptions: { queryFn: db.queryFn, jwtSecret: TEST_JWT_SECRET },
  });
  return { app, db };
}

function tokenFor(userId) {
  return signAccessToken(userId, { secret: TEST_JWT_SECRET, expiresIn: '1h' });
}

describe('GluSync Phase 4 Glucose Readings Unit & API Tests', () => {
  const userA = crypto.randomUUID();
  const userB = crypto.randomUUID();
  const todayIst = getTodayInTimezone('Asia/Kolkata');

  it('requires valid authentication on all five reading endpoints', async () => {
    const { app } = buildApp();
    const id = crypto.randomUUID();
    const expired = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      subject: userA,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: -5,
    });
    const tampered = `${tokenFor(userA).split('.').slice(0, 2).join('.')}.bad`;

    for (const reqPromise of [
      request(app).post('/api/readings').send({ reading_date: todayIst, time_slot: 'morning_fasting', glucose_value: 100 }),
      request(app).get('/api/readings'),
      request(app).get(`/api/readings/${id}`),
      request(app).patch(`/api/readings/${id}`).send({ glucose_value: 105 }),
      request(app).delete(`/api/readings/${id}`),
    ]) {
      assert.equal((await reqPromise).status, 401);
    }

    for (const badAuth of ['Bearer invalid.token.here', `Bearer ${expired}`, `Bearer ${tampered}`]) {
      const r = await request(app).get('/api/readings').set('Authorization', badAuth);
      assert.equal(r.status, 401);
    }
  });

  it('validates create reading inputs, boundaries, leap years, IST dates, and unknown fields', async () => {
    const { app } = buildApp();
    const auth = `Bearer ${tokenFor(userA)}`;

    // Missing / null / empty glucose value -> "Please enter a glucose value."
    for (const payload of [
      { reading_date: todayIst, time_slot: 'morning_fasting' },
      { reading_date: todayIst, time_slot: 'morning_fasting', glucose_value: null },
      { reading_date: todayIst, time_slot: 'morning_fasting', glucose_value: '' },
    ]) {
      const r = await request(app).post('/api/readings').set('Authorization', auth).send(payload);
      assert.equal(r.status, 400);
      assert.equal(r.body.message, 'Please enter a glucose value.');
    }

    // Invalid types, fractional, negative, out-of-range -> "Value must be between 40 and 600 mg/dl."
    for (const badVal of ['110', 110.5, true, [110], { v: 110 }, -10, 39, 601]) {
      const r = await request(app)
        .post('/api/readings')
        .set('Authorization', auth)
        .send({ reading_date: todayIst, time_slot: 'morning_fasting', glucose_value: badVal });
      assert.equal(r.status, 400);
      assert.equal(r.body.message, 'Value must be between 40 and 600 mg/dl.');
    }

    // Missing date, missing slot, invalid slot, invalid date format, impossible date, invalid leap day
    for (const badPayload of [
      { time_slot: 'morning_fasting', glucose_value: 100 },
      { reading_date: todayIst, glucose_value: 100 },
      { reading_date: todayIst, time_slot: 'bedtime', glucose_value: 100 },
      { reading_date: '17-12-2026', time_slot: 'morning_fasting', glucose_value: 100 },
      { reading_date: '2026-02-30', time_slot: 'morning_fasting', glucose_value: 100 },
      { reading_date: '2025-02-29', time_slot: 'morning_fasting', glucose_value: 100 },
    ]) {
      const r = await request(app).post('/api/readings').set('Authorization', auth).send(badPayload);
      assert.equal(r.status, 400);
    }

    // Future IST date -> "Date cannot be in the future."
    const [y, m, d] = todayIst.split('-').map(Number);
    const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    const futureRes = await request(app)
      .post('/api/readings')
      .set('Authorization', auth)
      .send({ reading_date: tomorrow, time_slot: 'morning_fasting', glucose_value: 100 });
    assert.equal(futureRes.status, 400);
    assert.equal(futureRes.body.message, 'Date cannot be in the future.');

    // Unexpected fields / client-supplied user_id rejected
    const extraRes = await request(app)
      .post('/api/readings')
      .set('Authorization', auth)
      .send({
        reading_date: todayIst,
        time_slot: 'morning_fasting',
        glucose_value: 100,
        user_id: userB,
      });
    assert.equal(extraRes.status, 400);

    // Valid boundary 40 & 600, current IST date, and valid leap day 2024-02-29
    const minRes = await request(app)
      .post('/api/readings')
      .set('Authorization', auth)
      .send({ reading_date: todayIst, time_slot: 'morning_fasting', glucose_value: 40 });
    assert.equal(minRes.status, 201);
    assert.equal(minRes.headers['cache-control'], 'no-store');
    assert.equal(minRes.body.reading.glucose_value, 40);

    const maxRes = await request(app)
      .post('/api/readings')
      .set('Authorization', auth)
      .send({ reading_date: '2024-02-29', time_slot: 'after_dinner', glucose_value: 600 });
    assert.equal(maxRes.status, 201);
    assert.equal(maxRes.body.reading.glucose_value, 600);

    for (const nearBoundary of [41, 599]) {
      const nbRes = await request(app)
        .post('/api/readings')
        .set('Authorization', auth)
        .send({ reading_date: '2024-02-28', time_slot: nearBoundary === 41 ? 'morning_fasting' : 'after_dinner', glucose_value: nearBoundary });
      assert.equal(nbRes.status, 201);
      assert.equal(nbRes.body.reading.glucose_value, nearBoundary);
    }
  });

  it('enforces duplicate slot and 4-per-day capacity with exact conflict messages', async () => {
    const { app } = buildApp();
    const auth = `Bearer ${tokenFor(userA)}`;

    // Create 3 slots first
    await request(app).post('/api/readings').set('Authorization', auth).send({
      reading_date: todayIst,
      time_slot: 'morning_fasting',
      glucose_value: 95,
    });
    await request(app).post('/api/readings').set('Authorization', auth).send({
      reading_date: todayIst,
      time_slot: 'after_breakfast',
      glucose_value: 135,
    });
    await request(app).post('/api/readings').set('Authorization', auth).send({
      reading_date: todayIst,
      time_slot: 'after_lunch',
      glucose_value: 140,
    });

    // Duplicate slot while day has < 4 readings
    const dupLunch = await request(app).post('/api/readings').set('Authorization', auth).send({
      reading_date: todayIst,
      time_slot: 'after_lunch',
      glucose_value: 145,
    });
    assert.equal(dupLunch.status, 409);
    assert.equal(dupLunch.body.message, 'You already have an After lunch reading for this date.');

    // Add 4th slot
    const fourth = await request(app).post('/api/readings').set('Authorization', auth).send({
      reading_date: todayIst,
      time_slot: 'after_dinner',
      glucose_value: 125,
    });
    assert.equal(fourth.status, 201);

    // 5th reading on full day -> "You can add only 4 readings per day."
    const fifth = await request(app).post('/api/readings').set('Authorization', auth).send({
      reading_date: todayIst,
      time_slot: 'morning_fasting',
      glucose_value: 100,
    });
    assert.equal(fifth.status, 409);
    assert.equal(fifth.body.message, 'You can add only 4 readings per day.');
  });

  it('lists readings scoped to owner with deterministic ordering, exact-date filter, and query validation', async () => {
    const { app } = buildApp();
    const authA = `Bearer ${tokenFor(userA)}`;
    const authB = `Bearer ${tokenFor(userB)}`;

    // Empty list -> 200 []
    const emptyRes = await request(app).get('/api/readings').set('Authorization', authA);
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.body.readings, []);

    await request(app).post('/api/readings').set('Authorization', authA).send({
      reading_date: '2026-12-15',
      time_slot: 'after_dinner',
      glucose_value: 130,
    });
    await request(app).post('/api/readings').set('Authorization', authA).send({
      reading_date: '2026-12-16',
      time_slot: 'after_lunch',
      glucose_value: 145,
    });
    await request(app).post('/api/readings').set('Authorization', authA).send({
      reading_date: '2026-12-16',
      time_slot: 'morning_fasting',
      glucose_value: 92,
    });
    await request(app).post('/api/readings').set('Authorization', authB).send({
      reading_date: '2026-12-16',
      time_slot: 'morning_fasting',
      glucose_value: 180,
    });

    const listA = await request(app).get('/api/readings').set('Authorization', authA);
    assert.equal(listA.status, 200);
    assert.equal(listA.body.readings.length, 3);
    assert.deepEqual(
      listA.body.readings.map((r) => `${r.reading_date}:${r.time_slot}`),
      ['2026-12-16:morning_fasting', '2026-12-16:after_lunch', '2026-12-15:after_dinner']
    );

    const filtered = await request(app)
      .get('/api/readings?date=2026-12-15')
      .set('Authorization', authA);
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.readings.length, 1);

    assert.equal(
      (await request(app).get('/api/readings?date=bad-date').set('Authorization', authA)).status,
      400
    );
    assert.equal(
      (await request(app).get('/api/readings?unknown=1').set('Authorization', authA)).status,
      400
    );
  });

  it('retrieves, partially updates, and deletes owned readings while blocking cross-user access with 404', async () => {
    const { app } = buildApp();
    const authA = `Bearer ${tokenFor(userA)}`;
    const authB = `Bearer ${tokenFor(userB)}`;

    // Fill 2026-12-10 with 4 readings for userA, and 1 reading on 2026-12-11
    const createdIds = [];
    for (const slot of ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner']) {
      const r = await request(app).post('/api/readings').set('Authorization', authA).send({
        reading_date: '2026-12-10',
        time_slot: slot,
        glucose_value: 110,
      });
      createdIds.push(r.body.reading.id);
    }
    const dec11 = await request(app).post('/api/readings').set('Authorization', authA).send({
      reading_date: '2026-12-11',
      time_slot: 'morning_fasting',
      glucose_value: 100,
    });
    const dec11Id = dec11.body.reading.id;

    // Invalid ID -> 400
    assert.equal(
      (await request(app).get('/api/readings/not-a-uuid').set('Authorization', authA)).status,
      400
    );

    // Nonexistent or cross-user GET/PATCH/DELETE -> 404
    const missingId = crypto.randomUUID();
    assert.equal((await request(app).get(`/api/readings/${missingId}`).set('Authorization', authA)).status, 404);
    assert.equal((await request(app).get(`/api/readings/${dec11Id}`).set('Authorization', authB)).status, 404);
    assert.equal(
      (await request(app).patch(`/api/readings/${dec11Id}`).set('Authorization', authB).send({ glucose_value: 120 })).status,
      404
    );
    assert.equal((await request(app).delete(`/api/readings/${dec11Id}`).set('Authorization', authB)).status, 404);

    // Owned GET -> 200
    assert.equal((await request(app).get(`/api/readings/${dec11Id}`).set('Authorization', authA)).status, 200);

    // Empty PATCH, invalid glucose, future date, invalid slot, ownership fields -> 400
    assert.equal((await request(app).patch(`/api/readings/${dec11Id}`).set('Authorization', authA).send({})).status, 400);
    assert.equal(
      (await request(app).patch(`/api/readings/${dec11Id}`).set('Authorization', authA).send({ glucose_value: 20 })).status,
      400
    );
    assert.equal(
      (await request(app).patch(`/api/readings/${dec11Id}`).set('Authorization', authA).send({ time_slot: 'snack' })).status,
      400
    );
    assert.equal(
      (await request(app).patch(`/api/readings/${dec11Id}`).set('Authorization', authA).send({ user_id: userB })).status,
      400
    );

    // Updating glucose on a full day (2026-12-10) succeeds
    const fullDayEdit = await request(app)
      .patch(`/api/readings/${createdIds[0]}`)
      .set('Authorization', authA)
      .send({ glucose_value: 115 });
    assert.equal(fullDayEdit.status, 200);
    assert.equal(fullDayEdit.body.reading.glucose_value, 115);

    // Updating without changing existing slot succeeds
    const sameSlotEdit = await request(app)
      .patch(`/api/readings/${dec11Id}`)
      .set('Authorization', authA)
      .send({ time_slot: 'morning_fasting', glucose_value: 102 });
    assert.equal(sameSlotEdit.status, 200);

    // Moving dec11 reading to full day 2026-12-10 -> 409
    const moveToFull = await request(app)
      .patch(`/api/readings/${dec11Id}`)
      .set('Authorization', authA)
      .send({ reading_date: '2026-12-10' });
    assert.equal(moveToFull.status, 409);

    // Slot-only, date-only, and multi-field updates
    assert.equal(
      (await request(app).patch(`/api/readings/${dec11Id}`).set('Authorization', authA).send({ time_slot: 'after_lunch' })).status,
      200
    );
    assert.equal(
      (await request(app).patch(`/api/readings/${dec11Id}`).set('Authorization', authA).send({ reading_date: '2026-12-12' })).status,
      200
    );
    const multiUpdate = await request(app)
      .patch(`/api/readings/${dec11Id}`)
      .set('Authorization', authA)
      .send({ reading_date: '2026-12-13', time_slot: 'after_dinner', glucose_value: 155 });
    assert.equal(multiUpdate.status, 200);
    assert.equal(multiUpdate.body.reading.glucose_value, 155);

    // Duplicate target slot on same day -> 409
    await request(app).post('/api/readings').set('Authorization', authA).send({
      reading_date: '2026-12-13',
      time_slot: 'morning_fasting',
      glucose_value: 90,
    });
    const dupTarget = await request(app)
      .patch(`/api/readings/${dec11Id}`)
      .set('Authorization', authA)
      .send({ time_slot: 'morning_fasting' });
    assert.equal(dupTarget.status, 409);

    // Delete reading -> 204 empty body, not retrievable, slot reusable
    const delRes = await request(app).delete(`/api/readings/${dec11Id}`).set('Authorization', authA);
    assert.equal(delRes.status, 204);
    assert.equal(delRes.text, '');
    assert.equal((await request(app).get(`/api/readings/${dec11Id}`).set('Authorization', authA)).status, 404);

    const reuse = await request(app).post('/api/readings').set('Authorization', authA).send({
      reading_date: '2026-12-13',
      time_slot: 'after_dinner',
      glucose_value: 130,
    });
    assert.equal(reuse.status, 201);
  });

  it('maps PostgreSQL constraint errors and sanitizes unexpected DB errors', async () => {
    const auth = `Bearer ${tokenFor(userA)}`;

    // Simulated race-condition 23505
    const { app: raceApp } = buildApp(async (sql) => {
      if (sql.includes('SELECT id, time_slot')) return { rows: [] };
      const err = new Error('unique violation');
      err.code = '23505';
      err.constraint = 'readings_unique_daily_slot';
      throw err;
    });
    const raceRes = await request(raceApp).post('/api/readings').set('Authorization', auth).send({
      reading_date: todayIst,
      time_slot: 'after_lunch',
      glucose_value: 120,
    });
    assert.equal(raceRes.status, 409);

    // Simulated 23514 future-date trigger error
    const { app: triggerApp } = buildApp(async (sql) => {
      if (sql.includes('SELECT id, time_slot')) return { rows: [] };
      const err = new Error('future date');
      err.code = '23514';
      err.constraint = 'readings_no_future_date';
      throw err;
    });
    const triggerRes = await request(triggerApp).post('/api/readings').set('Authorization', auth).send({
      reading_date: todayIst,
      time_slot: 'after_lunch',
      glucose_value: 120,
    });
    assert.equal(triggerRes.status, 400);
    assert.equal(triggerRes.body.message, 'Date cannot be in the future.');

    // Unexpected DB error -> sanitized 500
    const { app: failApp } = buildApp(async () => {
      throw new Error('ECONNREFUSED postgres://secret:pass@db.internal:5432/glusync');
    });
    const failRes = await request(failApp).get('/api/readings').set('Authorization', auth);
    assert.equal(failRes.status, 500);
    assert.equal(failRes.body.message, 'Internal Server Error');
    assert.ok(!JSON.stringify(failRes.body).includes('secret'));
  });
});
