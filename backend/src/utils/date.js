import { env } from '../config/env.js';

const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns today's calendar date (YYYY-MM-DD) in the configured application timezone.
 * Avoids UTC conversion bugs and dependence on the host machine's local timezone.
 * @param {string} [timeZone]
 * @returns {string}
 */
export function getTodayInTimezone(timeZone = env.appTimezone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Validates that a string is in exact YYYY-MM-DD format and represents a real Gregorian date.
 * @param {string} dateStr
 * @returns {boolean}
 */
export function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string' || !YYYY_MM_DD_REGEX.test(dateStr)) {
    return false;
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Checks whether a valid YYYY-MM-DD date string is after today's calendar date in IST.
 * @param {string} dateStr
 * @param {string} [timeZone]
 * @returns {boolean}
 */
export function isFutureDate(dateStr, timeZone = env.appTimezone) {
  return dateStr > getTodayInTimezone(timeZone);
}
