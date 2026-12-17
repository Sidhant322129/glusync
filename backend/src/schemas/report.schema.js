import { z } from 'zod';
import { isFutureDate, isValidCalendarDate } from '../utils/date.js';

export const REPORT_TYPES = {
  DAILY: 'daily',
  MONTH_TO_DATE: 'month-to-date',
  PREVIOUS_MONTH: 'previous-month',
};

export const EMPTY_REPORT_MESSAGE = 'No readings available for this period.';

/**
 * Builds the strict Zod query schema for report endpoints.
 * Accepts only optional `date` in YYYY-MM-DD format (no arrays, no empty string, no future IST dates).
 * @param {object} [options]
 * @param {() => Date} [options.getNow]
 */
export function createReportQuerySchema({ getNow = () => new Date() } = {}) {
  return z
    .object({
      date: z
        .string({
          invalid_type_error: 'Invalid date parameter. Expected a single YYYY-MM-DD string.',
        })
        .refine(
          isValidCalendarDate,
          'Invalid date parameter. Expected a valid YYYY-MM-DD calendar date.'
        )
        .refine((val) => !isFutureDate(val, undefined, getNow()), 'Date cannot be in the future.')
        .optional(),
    })
    .strict();
}

export const reportQuerySchema = createReportQuerySchema();
