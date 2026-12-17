import { getPool } from '../config/db.js';
import { formatDuplicateSlotMessage } from '../schemas/reading.schema.js';
import { AppError } from '../utils/errors.js';

const UPDATABLE_COLUMNS = ['reading_date', 'time_slot', 'glucose_value'];

function defaultQuery(text, params) {
  const pool = getPool();
  if (!pool) {
    throw new AppError('Database is not configured.', 500);
  }
  return pool.query(text, params);
}

async function defaultWithTransaction(fn) {
  const pool = getPool();
  if (!pool) {
    throw new AppError('Database is not configured.', 500);
  }
  const client = await pool.connect();
  await client.query('BEGIN');
  try {
    const result = await fn((text, params) => client.query(text, params));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function formatReading(row) {
  return {
    id: row.id,
    reading_date:
      row.reading_date instanceof Date
        ? row.reading_date.toISOString().slice(0, 10)
        : String(row.reading_date).slice(0, 10),
    time_slot: row.time_slot,
    glucose_value: row.glucose_value,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Checks daily capacity (max 4) and slot uniqueness with deterministic precedence.
 */
async function assertNoDailyConflict(
  queryFn,
  { userId, readingDate, timeSlot, excludeId = null }
) {
  const params = excludeId ? [userId, readingDate, excludeId] : [userId, readingDate];
  const excludeClause = excludeId ? ' AND id <> $3' : '';

  const existingRes = await queryFn(
    `SELECT id, time_slot
     FROM public.glucose_readings
     WHERE user_id = $1 AND reading_date = $2${excludeClause}`,
    params
  );

  if (existingRes.rows.length >= 4) {
    throw new AppError('You can add only 4 readings per day.', 409);
  }

  if (existingRes.rows.some((row) => row.time_slot === timeSlot)) {
    throw new AppError(formatDuplicateSlotMessage(timeSlot), 409);
  }
}

/**
 * Translates PostgreSQL constraint/trigger errors into safe, user-facing HTTP errors.
 */
async function translateDatabaseError(
  error,
  queryFn,
  { userId, readingDate, timeSlot, excludeId = null } = {}
) {
  if (error instanceof AppError) {
    throw error;
  }

  if (error?.code === '23505' || error?.constraint === 'readings_unique_daily_slot') {
    if (userId && readingDate && timeSlot) {
      await assertNoDailyConflict(queryFn, {
        userId,
        readingDate,
        timeSlot,
        excludeId,
      });
      throw new AppError(formatDuplicateSlotMessage(timeSlot), 409);
    }
    throw new AppError('Duplicate reading for this date and slot.', 409);
  }

  if (error?.code === '23514') {
    if (error.constraint === 'readings_no_future_date') {
      throw new AppError('Date cannot be in the future.', 400);
    }
    if (error.constraint === 'readings_valid_glucose') {
      throw new AppError('Value must be between 40 and 600 mg/dl.', 400);
    }
    if (error.constraint === 'readings_valid_slot') {
      throw new AppError('Invalid time slot.', 400);
    }
  }

  if (error?.code === '23503' && error.constraint === 'readings_user_fk') {
    throw new AppError('Authentication required.', 401);
  }

  if (error?.code === '23502') {
    throw new AppError('Missing required reading field.', 400);
  }

  throw error;
}

/**
 * Creates the glucose readings service with injectable DB helpers for unit testing.
 * @param {object} [options]
 * @param {(text: string, params?: any[]) => Promise<{ rows: any[], rowCount?: number }>} [options.queryFn]
 * @param {(fn: (txQuery: Function) => Promise<any>) => Promise<any>} [options.withTransaction]
 */
export function createReadingService({
  queryFn = defaultQuery,
  withTransaction,
} = {}) {
  const runInTransaction =
    withTransaction ||
    (queryFn === defaultQuery ? defaultWithTransaction : (fn) => fn(queryFn));

  return {
    async createReading(userId, { reading_date, time_slot, glucose_value }) {
      await assertNoDailyConflict(queryFn, {
        userId,
        readingDate: reading_date,
        timeSlot: time_slot,
      });

      try {
        const res = await queryFn(
          `INSERT INTO public.glucose_readings (user_id, reading_date, time_slot, glucose_value)
           VALUES ($1, $2, $3, $4)
           RETURNING id, reading_date::text AS reading_date, time_slot, glucose_value, created_at, updated_at`,
          [userId, reading_date, time_slot, glucose_value]
        );
        return formatReading(res.rows[0]);
      } catch (error) {
        await translateDatabaseError(error, queryFn, {
          userId,
          readingDate: reading_date,
          timeSlot: time_slot,
        });
      }
    },

    async listReadings(userId, { date } = {}) {
      const params = date ? [userId, date] : [userId];
      const dateFilter = date ? ' AND reading_date = $2' : '';

      const res = await queryFn(
        `SELECT id, reading_date::text AS reading_date, time_slot, glucose_value, created_at, updated_at
         FROM public.glucose_readings
         WHERE user_id = $1${dateFilter}
         ORDER BY reading_date DESC,
           CASE time_slot
             WHEN 'morning_fasting' THEN 1
             WHEN 'after_breakfast' THEN 2
             WHEN 'after_lunch' THEN 3
             WHEN 'after_dinner' THEN 4
           END,
           id`,
        params
      );

      return res.rows.map(formatReading);
    },

    async getReadingById(userId, readingId) {
      const res = await queryFn(
        `SELECT id, reading_date::text AS reading_date, time_slot, glucose_value, created_at, updated_at
         FROM public.glucose_readings
         WHERE id = $1 AND user_id = $2`,
        [readingId, userId]
      );

      if (res.rows.length === 0) {
        throw new AppError('Reading not found.', 404);
      }

      return formatReading(res.rows[0]);
    },

    async updateReading(userId, readingId, updates) {
      let targetContext = null;

      try {
        return await runInTransaction(async (txQuery) => {
          const existingRes = await txQuery(
            `SELECT id, reading_date::text AS reading_date, time_slot, glucose_value
             FROM public.glucose_readings
             WHERE id = $1 AND user_id = $2
             FOR UPDATE`,
            [readingId, userId]
          );

          if (existingRes.rows.length === 0) {
            throw new AppError('Reading not found.', 404);
          }

          const existing = formatReading(existingRes.rows[0]);
          const nextDate = updates.reading_date ?? existing.reading_date;
          const nextSlot = updates.time_slot ?? existing.time_slot;
          targetContext = {
            userId,
            readingDate: nextDate,
            timeSlot: nextSlot,
            excludeId: readingId,
          };

          if (nextDate !== existing.reading_date || nextSlot !== existing.time_slot) {
            await assertNoDailyConflict(txQuery, targetContext);
          }

          const setClauses = [];
          const params = [];
          for (const column of UPDATABLE_COLUMNS) {
            if (Object.hasOwn(updates, column) && updates[column] !== undefined) {
              params.push(updates[column]);
              setClauses.push(`${column} = $${params.length}`);
            }
          }

          params.push(readingId, userId);
          const idParam = `$${params.length - 1}`;
          const userParam = `$${params.length}`;

          const updateRes = await txQuery(
            `UPDATE public.glucose_readings
             SET ${setClauses.join(', ')}
             WHERE id = ${idParam} AND user_id = ${userParam}
             RETURNING id, reading_date::text AS reading_date, time_slot, glucose_value, created_at, updated_at`,
            params
          );

          if (updateRes.rows.length === 0) {
            throw new AppError('Reading not found.', 404);
          }

          return formatReading(updateRes.rows[0]);
        });
      } catch (error) {
        await translateDatabaseError(error, queryFn, targetContext || { userId });
      }
    },

    async deleteReading(userId, readingId) {
      const res = await queryFn(
        `DELETE FROM public.glucose_readings
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [readingId, userId]
      );

      if (res.rows.length === 0) {
        throw new AppError('Reading not found.', 404);
      }
    },
  };
}
