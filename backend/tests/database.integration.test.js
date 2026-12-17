import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import { buildSampleReadings, DEMO_USER, seedDemoData } from '../scripts/seed.js';
import { closePool, getPool } from '../src/config/db.js';
import { loadEnv } from '../src/config/env.js';

const RUN_DB_TESTS = process.env.RUN_DB_INTEGRATION_TESTS === 'true';

let pool = null;
let bcryptHash = '';

/**
 * Runs a test callback inside a dedicated transaction that is always rolled back.
 * Provides a helper `expectSqlError` using SAVEPOINTs so expected constraint errors
 * do not abort the outer test transaction.
 */
async function withRollback(fn) {
  const client = await pool.connect();
  await client.query('BEGIN');

  let savepointCounter = 0;

  async function expectSqlError(queryText, params, expectedCode, expectedConstraint) {
    const sp = `sp_${++savepointCounter}`;
    await client.query(`SAVEPOINT ${sp}`);
    try {
      await client.query(queryText, params);
      assert.fail(`Expected SQL error ${expectedCode} (${expectedConstraint || 'any'}), but query succeeded`);
    } catch (err) {
      await client.query(`ROLLBACK TO SAVEPOINT ${sp}`);
      await client.query(`RELEASE SAVEPOINT ${sp}`);
      assert.equal(err.code, expectedCode);
      if (expectedConstraint) {
        assert.equal(err.constraint, expectedConstraint);
      }
      return err;
    }
  }

  try {
    await fn(client, { expectSqlError });
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

async function insertTestUser(client, suffix = crypto.randomUUID()) {
  const email = `glusync.test.${suffix}@example.com`;
  const res = await client.query(
    `INSERT INTO public.users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, name, email, created_at, updated_at`,
    [`Test User ${suffix}`, email, bcryptHash]
  );
  return res.rows[0];
}

async function getIstToday(client) {
  const res = await client.query(
    `SELECT (NOW() AT TIME ZONE 'Asia/Kolkata')::date::text AS ist_today`
  );
  return res.rows[0].ist_today;
}

describe(
  'GluSync PostgreSQL Schema Integration Tests',
  { skip: !RUN_DB_TESTS && 'Set RUN_DB_INTEGRATION_TESTS=true to run live DB integration tests' },
  () => {
    before(async () => {
      loadEnv({ requireDatabaseUrl: true });
      pool = getPool();
      assert.ok(pool, 'PostgreSQL pool must be initialized');
      bcryptHash = await bcrypt.hash('TestPass#2026', 10);
    });

    after(async () => {
      await closePool();
    });

    it('1. creates a valid user with bcrypt password hash', async () => {
      await withRollback(async (client) => {
        const user = await insertTestUser(client);
        assert.ok(user.id);
        assert.ok(user.created_at);
        assert.ok(user.updated_at);
      });
    });

    it('2. rejects duplicate normalized email (23505 users_email_unique)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const user = await insertTestUser(client);
        await expectSqlError(
          `INSERT INTO public.users (name, email, password_hash) VALUES ($1, $2, $3)`,
          ['Duplicate User', user.email, bcryptHash],
          '23505',
          'users_email_unique'
        );
      });
    });

    it('3. rejects missing, blank, or unnormalized mandatory user fields', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const suffix = crypto.randomUUID();
        await expectSqlError(
          `INSERT INTO public.users (name, email, password_hash) VALUES ($1, $2, $3)`,
          [null, `nullname.${suffix}@example.com`, bcryptHash],
          '23502'
        );
        await expectSqlError(
          `INSERT INTO public.users (name, email, password_hash) VALUES ($1, $2, $3)`,
          ['   ', `blankname.${suffix}@example.com`, bcryptHash],
          '23514',
          'users_name_not_empty'
        );
        await expectSqlError(
          `INSERT INTO public.users (name, email, password_hash) VALUES ($1, $2, $3)`,
          ['Mixed Case', `Mixed.${suffix}@Example.com`, bcryptHash],
          '23514',
          'users_email_normalized'
        );
        await expectSqlError(
          `INSERT INTO public.users (name, email, password_hash) VALUES ($1, $2, $3)`,
          ['No Hash', `nohash.${suffix}@example.com`, null],
          '23514',
          'users_auth_method_required'
        );
      });
    });

    it('4. inserts a valid glucose reading', async () => {
      await withRollback(async (client) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);
        const res = await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)
           RETURNING id, user_id, reading_date::text AS reading_date, time_slot, glucose_value`,
          [user.id, today, 'morning_fasting', 98]
        );
        assert.equal(res.rows[0].glucose_value, 98);
        assert.equal(res.rows[0].time_slot, 'morning_fasting');
        assert.equal(res.rows[0].reading_date, today);
      });
    });

    it('5. accepts minimum glucose boundary of 40', async () => {
      await withRollback(async (client) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);
        const res = await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4) RETURNING glucose_value`,
          [user.id, today, 'morning_fasting', 40]
        );
        assert.equal(res.rows[0].glucose_value, 40);
      });
    });

    it('6. accepts maximum glucose boundary of 600', async () => {
      await withRollback(async (client) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);
        const res = await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4) RETURNING glucose_value`,
          [user.id, today, 'after_dinner', 600]
        );
        assert.equal(res.rows[0].glucose_value, 600);
      });
    });

    it('7. rejects glucose value 39 (23514 readings_valid_glucose)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);
        await expectSqlError(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [user.id, today, 'morning_fasting', 39],
          '23514',
          'readings_valid_glucose'
        );
      });
    });

    it('8. rejects glucose value 601 (23514 readings_valid_glucose)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);
        await expectSqlError(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [user.id, today, 'morning_fasting', 601],
          '23514',
          'readings_valid_glucose'
        );
      });
    });

    it('9. rejects NULL glucose value (23502)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);
        await expectSqlError(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [user.id, today, 'morning_fasting', null],
          '23502'
        );
      });
    });

    it('10. rejects invalid time slot (23514 readings_valid_slot)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);
        await expectSqlError(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [user.id, today, 'midnight_snack', 110],
          '23514',
          'readings_valid_slot'
        );
      });
    });

    it('11. rejects duplicate slot on the same date for the same user (23505)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);
        await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [user.id, today, 'after_lunch', 142]
        );
        await expectSqlError(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [user.id, today, 'after_lunch', 148],
          '23505',
          'readings_unique_daily_slot'
        );
      });
    });

    it('12 & 13. allows all four permitted slots and rejects a fifth reading on the same day', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);
        const slots = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];

        for (const [idx, slot] of slots.entries()) {
          await client.query(
            `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
             VALUES ($1, $2, $3, $4)`,
            [user.id, today, slot, 100 + idx * 10]
          );
        }

        const countRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM public.glucose_readings WHERE user_id = $1 AND reading_date = $2`,
          [user.id, today]
        );
        assert.equal(countRes.rows[0].cnt, 4);

        // Fifth reading with an existing slot is rejected by unique constraint
        await expectSqlError(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [user.id, today, 'morning_fasting', 105],
          '23505',
          'readings_unique_daily_slot'
        );

        // Fifth reading with a different slot name is rejected by slot check constraint
        await expectSqlError(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [user.id, today, 'bedtime', 105],
          '23514',
          'readings_valid_slot'
        );
      });
    });

    it('14. allows the same slot on another past date', async () => {
      await withRollback(async (client) => {
        const user = await insertTestUser(client);
        const datesRes = await client.query(
          `SELECT ((NOW() AT TIME ZONE 'Asia/Kolkata')::date)::text AS d1,
                  ((NOW() AT TIME ZONE 'Asia/Kolkata')::date - 1)::text AS d2`
        );
        const { d1, d2 } = datesRes.rows[0];

        await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, 'morning_fasting', 95), ($1, $3, 'morning_fasting', 99)`,
          [user.id, d1, d2]
        );

        const countRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM public.glucose_readings WHERE user_id = $1`,
          [user.id]
        );
        assert.equal(countRes.rows[0].cnt, 2);
      });
    });

    it('15. allows the same slot and date for another user', async () => {
      await withRollback(async (client) => {
        const userA = await insertTestUser(client, `a-${crypto.randomUUID()}`);
        const userB = await insertTestUser(client, `b-${crypto.randomUUID()}`);
        const today = await getIstToday(client);

        await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $3, 'morning_fasting', 92), ($2, $3, 'morning_fasting', 118)`,
          [userA.id, userB.id, today]
        );
      });
    });

    it('16. rejects invalid user_id foreign key (23503 readings_user_fk)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const today = await getIstToday(client);
        await expectSqlError(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [crypto.randomUUID(), today, 'morning_fasting', 100],
          '23503',
          'readings_user_fk'
        );
      });
    });

    it('17. rejects future reading date in Asia/Kolkata (23514 readings_no_future_date)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const user = await insertTestUser(client);
        const tomorrowRes = await client.query(
          `SELECT ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1)::text AS tomorrow`
        );
        await expectSqlError(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)`,
          [user.id, tomorrowRes.rows[0].tomorrow, 'morning_fasting', 100],
          '23514',
          'readings_no_future_date'
        );
      });
    });

    it('18. rejects updating a reading to a conflicting date and slot (23505)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);

        await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, 'morning_fasting', 95)`,
          [user.id, today]
        );
        const second = await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, 'after_breakfast', 135) RETURNING id`,
          [user.id, today]
        );

        await expectSqlError(
          `UPDATE public.glucose_readings SET time_slot = 'morning_fasting' WHERE id = $1`,
          [second.rows[0].id],
          '23505',
          'readings_unique_daily_slot'
        );
      });
    });

    it('19. updates updated_at via trigger on both users and glucose_readings', async () => {
      await withRollback(async (client) => {
        const email = `trigger.test.${crypto.randomUUID()}@example.com`;
        const userRes = await client.query(
          `INSERT INTO public.users (name, email, password_hash, updated_at)
           VALUES ($1, $2, $3, NOW() - INTERVAL '1 hour')
           RETURNING id, updated_at`,
          ['Trigger User', email, bcryptHash]
        );
        const userId = userRes.rows[0].id;
        const oldUserUpdatedAt = new Date(userRes.rows[0].updated_at).getTime();

        const updatedUser = await client.query(
          `UPDATE public.users SET name = 'Trigger User Updated' WHERE id = $1 RETURNING updated_at`,
          [userId]
        );
        assert.ok(new Date(updatedUser.rows[0].updated_at).getTime() > oldUserUpdatedAt);

        const today = await getIstToday(client);
        const readingRes = await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value, updated_at)
           VALUES ($1, $2, 'morning_fasting', 100, NOW() - INTERVAL '1 hour')
           RETURNING id, updated_at`,
          [userId, today]
        );
        const oldReadingUpdatedAt = new Date(readingRes.rows[0].updated_at).getTime();

        const updatedReading = await client.query(
          `UPDATE public.glucose_readings SET glucose_value = 108 WHERE id = $1 RETURNING updated_at`,
          [readingRes.rows[0].id]
        );
        assert.ok(new Date(updatedReading.rows[0].updated_at).getTime() > oldReadingUpdatedAt);
      });
    });

    it('20. cascades deletion of an isolated test user to their glucose readings', async () => {
      await withRollback(async (client) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);

        await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, 'morning_fasting', 95), ($1, $2, 'after_lunch', 140)`,
          [user.id, today]
        );

        await client.query(`DELETE FROM public.users WHERE id = $1`, [user.id]);

        const remaining = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM public.glucose_readings WHERE user_id = $1`,
          [user.id]
        );
        assert.equal(remaining.rows[0].cnt, 0);
      });
    });

    it('21. revokes direct table access from anon, authenticated, and PUBLIC', async () => {
      await withRollback(async (client) => {
        const res = await client.query(`
          SELECT
            has_table_privilege('anon', 'public.users', 'SELECT') AS anon_users_select,
            has_table_privilege('anon', 'public.glucose_readings', 'SELECT') AS anon_readings_select,
            has_table_privilege('authenticated', 'public.users', 'SELECT') AS auth_users_select,
            has_table_privilege('authenticated', 'public.glucose_readings', 'SELECT') AS auth_readings_select,
            has_table_privilege('public', 'public.users', 'SELECT') AS pub_users_select,
            has_table_privilege('public', 'public.glucose_readings', 'SELECT') AS pub_readings_select
        `);
        const row = res.rows[0];
        assert.equal(row.anon_users_select, false);
        assert.equal(row.anon_readings_select, false);
        assert.equal(row.auth_users_select, false);
        assert.equal(row.auth_readings_select, false);
        assert.equal(row.pub_users_select, false);
        assert.equal(row.pub_readings_select, false);
      });
    });

    it('22. enables Row-Level Security on both application tables', async () => {
      await withRollback(async (client) => {
        const res = await client.query(`
          SELECT relname, relrowsecurity
          FROM pg_class
          WHERE relnamespace = 'public'::regnamespace
            AND relname IN ('users', 'glucose_readings')
          ORDER BY relname
        `);
        assert.equal(res.rows.length, 2);
        for (const row of res.rows) {
          assert.equal(row.relrowsecurity, true, `Expected RLS enabled on ${row.relname}`);
        }
      });
    });

    it('23. computes aggregate SQL (highest, lowest, avg rounded to 1 decimal, count) and empty results', async () => {
      await withRollback(async (client) => {
        const user = await insertTestUser(client);
        const today = await getIstToday(client);

        const emptyAgg = await client.query(
          `SELECT
             MAX(glucose_value) AS highest,
             MIN(glucose_value) AS lowest,
             ROUND(AVG(glucose_value), 1)::float AS average,
             COUNT(*)::int AS count
           FROM public.glucose_readings
           WHERE user_id = $1 AND reading_date = $2`,
          [user.id, today]
        );
        assert.equal(emptyAgg.rows[0].highest, null);
        assert.equal(emptyAgg.rows[0].lowest, null);
        assert.equal(emptyAgg.rows[0].average, null);
        assert.equal(emptyAgg.rows[0].count, 0);

        await client.query(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES
             ($1, $2, 'morning_fasting', 95),
             ($1, $2, 'after_breakfast', 142),
             ($1, $2, 'after_lunch', 131)`,
          [user.id, today]
        );

        const agg = await client.query(
          `SELECT
             MAX(glucose_value) AS highest,
             MIN(glucose_value) AS lowest,
             ROUND(AVG(glucose_value), 1)::float AS average,
             COUNT(*)::int AS count
           FROM public.glucose_readings
           WHERE user_id = $1 AND reading_date = $2`,
          [user.id, today]
        );
        // (95 + 142 + 131) / 3 = 368 / 3 = 122.666... -> 122.7
        assert.equal(agg.rows[0].highest, 142);
        assert.equal(agg.rows[0].lowest, 95);
        assert.equal(agg.rows[0].average, 122.7);
        assert.equal(agg.rows[0].count, 3);
      });
    });
    it('24. seeds demo user and sample readings idempotently inside rolled-back transaction', async () => {
      await withRollback(async (client) => {
        // Ensure clean slate for demo email inside this transaction if already seeded
        await client.query(`DELETE FROM public.users WHERE email = $1`, [DEMO_USER.email]);

        const firstRun = await seedDemoData(client, { bcryptRounds: 4 });
        assert.equal(firstRun.createdUser, true);
        assert.ok(firstRun.insertedReadings >= 16);

        const secondRun = await seedDemoData(client, { bcryptRounds: 4 });
        assert.equal(secondRun.createdUser, false);
        assert.equal(secondRun.insertedReadings, 0);

        const jan1Readings = buildSampleReadings('2026-01-01');
        assert.ok(jan1Readings.some((r) => r.readingDate.startsWith('2025-12-')));

        const leapReadings = buildSampleReadings('2024-03-01');
        assert.ok(leapReadings.some((r) => r.readingDate.startsWith('2024-02-')));
      });
    });

    it('25. enforces Google-only account constraints (null password_hash, unique google_sub, auth method required)', async () => {
      await withRollback(async (client, { expectSqlError }) => {
        const sub = `google-sub-${crypto.randomUUID()}`;
        const email = `google.only.${crypto.randomUUID()}@example.com`;

        // Google-only user with NULL password_hash succeeds
        const gUser = await client.query(
          `INSERT INTO public.users (name, email, google_sub)
           VALUES ($1, $2, $3)
           RETURNING id, password_hash, google_sub`,
          ['Google User', email, sub]
        );
        assert.equal(gUser.rows[0].password_hash, null);
        assert.equal(gUser.rows[0].google_sub, sub);

        // Duplicate google_sub rejected
        await expectSqlError(
          `INSERT INTO public.users (name, email, google_sub) VALUES ($1, $2, $3)`,
          ['Google Dup', `other.${email}`, sub],
          '23505',
          'users_google_sub_unique'
        );

        // Neither password_hash nor google_sub rejected
        await expectSqlError(
          `INSERT INTO public.users (name, email) VALUES ($1, $2)`,
          ['No Auth', `noauth.${email}`],
          '23514',
          'users_auth_method_required'
        );

        // Empty google_sub rejected
        await expectSqlError(
          `INSERT INTO public.users (name, email, google_sub) VALUES ($1, $2, $3)`,
          ['Empty Sub', `emptysub.${email}`, '   '],
          '23514',
          'users_google_sub_not_empty'
        );
      });
    });
  }
);
