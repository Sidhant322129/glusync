import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { closePool, getPool } from '../src/config/db.js';
import { loadEnv } from '../src/config/env.js';

export const DEMO_USER = {
  name: 'GluSync Demo',
  email: 'demo@example.com',
  password: 'GluSyncDemo@2026',
};

const SLOTS = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];

function formatDateParts(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Generates deterministic sample readings for today (IST), earlier dates in the
 * current month (if any), and multiple dates in the previous calendar month.
 * Handles January -> December rollover and leap-year February lengths.
 * @param {string} istTodayStr YYYY-MM-DD in Asia/Kolkata
 */
export function buildSampleReadings(istTodayStr) {
  const [year, month, day] = istTodayStr.split('-').map(Number);
  const readings = [];

  // 1. All four slots on the current IST date
  const todayValues = [96, 142, 134, 128];
  SLOTS.forEach((slot, idx) => {
    readings.push({
      readingDate: istTodayStr,
      timeSlot: slot,
      glucoseValue: todayValues[idx],
    });
  });

  // 2. Earlier available dates in the current calendar month
  if (day > 1) {
    const candidateDays = Array.from(
      new Set([1, Math.max(1, Math.floor(day / 2)), day - 1])
    ).filter((d) => d < day);

    candidateDays.forEach((d, dayIdx) => {
      const dateStr = formatDateParts(year, month, d);
      readings.push({
        readingDate: dateStr,
        timeSlot: 'morning_fasting',
        glucoseValue: 92 + dayIdx * 4,
      });
      readings.push({
        readingDate: dateStr,
        timeSlot: 'after_lunch',
        glucoseValue: 130 + dayIdx * 5,
      });
      readings.push({
        readingDate: dateStr,
        timeSlot: 'after_dinner',
        glucoseValue: 122 + dayIdx * 3,
      });
    });
  }

  // 3. Multiple dates in the previous calendar month (handles January & leap years)
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const daysInPrevMonth = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const prevMonthDays = [3, 10, 18, Math.min(25, daysInPrevMonth)];

  prevMonthDays.forEach((d, idx) => {
    const dateStr = formatDateParts(prevYear, prevMonth, d);
    readings.push({
      readingDate: dateStr,
      timeSlot: 'morning_fasting',
      glucoseValue: 94 + idx * 3,
    });
    readings.push({
      readingDate: dateStr,
      timeSlot: 'after_breakfast',
      glucoseValue: 136 + idx * 4,
    });
    readings.push({
      readingDate: dateStr,
      timeSlot: 'after_lunch',
      glucoseValue: 129 + idx * 3,
    });
    if (idx % 2 === 0) {
      readings.push({
        readingDate: dateStr,
        timeSlot: 'after_dinner',
        glucoseValue: 124 + idx * 2,
      });
    }
  });

  return readings;
}

/**
 * Seeds the demo user and sample readings inside a transaction.
 * Idempotent and safe against conflicts with non-demo accounts.
 */
export async function seedDemoData(client, { bcryptRounds = 12 } = {}) {
  const existingRes = await client.query(
    `SELECT id, name, email, password_hash
     FROM public.users
     WHERE email = $1`,
    [DEMO_USER.email]
  );

  let userId;
  let createdUser = false;

  if (existingRes.rows.length > 0) {
    const existing = existingRes.rows[0];
    const passwordMatches = await bcrypt.compare(
      DEMO_USER.password,
      existing.password_hash
    );

    if (existing.name !== DEMO_USER.name && !passwordMatches) {
      throw new Error(
        `Seed conflict: account ${DEMO_USER.email} already exists and does not match the demo account.`
      );
    }

    userId = existing.id;
  } else {
    const passwordHash = await bcrypt.hash(DEMO_USER.password, bcryptRounds);
    const insertUserRes = await client.query(
      `INSERT INTO public.users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [DEMO_USER.name, DEMO_USER.email, passwordHash]
    );
    userId = insertUserRes.rows[0].id;
    createdUser = true;
  }

  const istRes = await client.query(
    `SELECT (NOW() AT TIME ZONE 'Asia/Kolkata')::date::text AS ist_today`
  );
  const istToday = istRes.rows[0].ist_today;
  const sampleReadings = buildSampleReadings(istToday);

  let insertedReadings = 0;
  for (const reading of sampleReadings) {
    const res = await client.query(
      `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, reading_date, time_slot) DO NOTHING
       RETURNING id`,
      [userId, reading.readingDate, reading.timeSlot, reading.glucoseValue]
    );
    insertedReadings += res.rowCount;
  }

  return {
    userId,
    createdUser,
    totalPreparedReadings: sampleReadings.length,
    insertedReadings,
    istToday,
  };
}

async function main() {
  const runtimeEnv = loadEnv({ requireDatabaseUrl: true, requireJwtSecret: false });

  if (runtimeEnv.nodeEnv === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'Demo seeding is disabled in production. Set ALLOW_DEMO_SEED=true only for explicitly authorized evaluation databases.'
    );
  }

  const pool = getPool();
  if (!pool) {
    throw new Error('Database pool could not be initialized.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const summary = await seedDemoData(client, {
      bcryptRounds: runtimeEnv.bcryptRounds,
    });
    await client.query('COMMIT');
    console.log(
      `Demo seed complete (IST ${summary.istToday}): user=${summary.createdUser ? 'created' : 'existing'}, insertedReadings=${summary.insertedReadings}/${summary.totalPreparedReadings}`
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await closePool();
  }
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((error) => {
    console.error('Demo seed failed:', error.message);
    process.exit(1);
  });
}
