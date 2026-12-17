import { getPool } from '../config/db.js';
import { env } from '../config/env.js';
import { EMPTY_REPORT_MESSAGE, REPORT_TYPES } from '../schemas/report.schema.js';
import { getReportDateRange, getTodayInTimezone } from '../utils/date.js';
import { AppError } from '../utils/errors.js';

function defaultQuery(text, params) {
  const pool = getPool();
  if (!pool) {
    throw new AppError('Database is not configured.', 500);
  }
  return pool.query(text, params);
}

function toNullableNumber(value) {
  if (value === null || value === undefined) {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeSummary(row) {
  const count = Number(row?.count ?? 0);
  return {
    highest: toNullableNumber(row?.highest),
    lowest: toNullableNumber(row?.lowest),
    average: toNullableNumber(row?.average),
    count: Number.isInteger(count) && count >= 0 ? count : 0,
  };
}

/**
 * Creates the glucose reports service with injectable queryFn and clock for unit testing.
 * @param {object} [options]
 * @param {(text: string, params?: any[]) => Promise<{ rows: any[] }>} [options.queryFn]
 * @param {() => Date} [options.getNow]
 */
export function createReportService({
  queryFn = defaultQuery,
  getNow = () => new Date(),
} = {}) {
  async function getPeriodAggregateReport(reportType, userId, dateParam) {
    const selectedDate = dateParam || getTodayInTimezone(env.appTimezone, getNow());
    const period = getReportDateRange(reportType, selectedDate);

    const res = await queryFn(
      `SELECT
         MAX(glucose_value) AS highest,
         MIN(glucose_value) AS lowest,
         ROUND(AVG(glucose_value), 1) AS average,
         COUNT(*) AS count
       FROM public.glucose_readings
       WHERE user_id = $1
         AND reading_date BETWEEN $2::date AND $3::date`,
      [userId, period.startDate, period.endDate]
    );

    const summary = normalizeSummary(res.rows[0]);
    return {
      success: true,
      reportType,
      selectedDate,
      period,
      summary,
      ...(summary.count === 0 ? { message: EMPTY_REPORT_MESSAGE } : {}),
    };
  }

  return {
    async getDailyReport(userId, dateParam) {
      const selectedDate = dateParam || getTodayInTimezone(env.appTimezone, getNow());
      const period = getReportDateRange(REPORT_TYPES.DAILY, selectedDate);

      const res = await queryFn(
        `WITH daily_readings AS (
           SELECT
             id,
             reading_date::text AS reading_date,
             time_slot,
             glucose_value
           FROM public.glucose_readings
           WHERE user_id = $1
             AND reading_date = $2::date
         )
         SELECT
           MAX(glucose_value) AS highest,
           MIN(glucose_value) AS lowest,
           ROUND(AVG(glucose_value), 1) AS average,
           COUNT(*) AS count,
           COALESCE(
             JSONB_AGG(
               JSONB_BUILD_OBJECT(
                 'id', id,
                 'reading_date', reading_date,
                 'time_slot', time_slot,
                 'glucose_value', glucose_value
               )
               ORDER BY CASE time_slot
                 WHEN 'morning_fasting' THEN 1
                 WHEN 'after_breakfast' THEN 2
                 WHEN 'after_lunch' THEN 3
                 WHEN 'after_dinner' THEN 4
               END,
               id
             ),
             '[]'::jsonb
           ) AS readings
         FROM daily_readings`,
        [userId, selectedDate]
      );

      const row = res.rows[0] || {};
      const summary = normalizeSummary(row);
      const readings = Array.isArray(row.readings) ? row.readings : [];

      return {
        success: true,
        reportType: REPORT_TYPES.DAILY,
        selectedDate,
        period,
        summary,
        readings,
        ...(summary.count === 0 ? { message: EMPTY_REPORT_MESSAGE } : {}),
      };
    },

    async getMonthToDateReport(userId, dateParam) {
      return getPeriodAggregateReport(REPORT_TYPES.MONTH_TO_DATE, userId, dateParam);
    },

    async getPreviousMonthReport(userId, dateParam) {
      return getPeriodAggregateReport(REPORT_TYPES.PREVIOUS_MONTH, userId, dateParam);
    },
  };
}
