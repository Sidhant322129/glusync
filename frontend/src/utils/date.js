import { APP_TIMEZONE } from './constants.js';

const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Kolkata using formatToParts.
 * Never uses Date.toISOString().slice(0, 10) which shifts around IST midnight.
 * @param {Date} [now]
 * @returns {string}
 */
export function getTodayIst(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

/**
 * Validates exact YYYY-MM-DD format and Gregorian calendar existence (1900–9999).
 * @param {string} dateStr
 * @returns {boolean}
 */
export function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string' || !YYYY_MM_DD_REGEX.test(dateStr)) {
    return false;
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  if (year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) {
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
 * Checks whether a YYYY-MM-DD string is after today's Asia/Kolkata date.
 * @param {string} dateStr
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isFutureIstDate(dateStr, now = new Date()) {
  return dateStr > getTodayIst(now);
}

/**
 * Formats a YYYY-MM-DD date-only string for human display without timezone shifting.
 * @param {string} dateStr
 * @returns {string}
 */
export function formatDisplayDate(dateStr) {
  if (!isValidCalendarDate(dateStr)) {
    return dateStr || '—';
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(utcDate);
}

/**
 * Formats a short date range label (e.g. "1 December 2026 – 17 December 2026").
 * @param {string} startDate
 * @param {string} endDate
 * @returns {string}
 */
export function formatPeriodRange(startDate, endDate) {
  if (!startDate || !endDate) return '—';
  if (startDate === endDate) return formatDisplayDate(startDate);
  return `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`;
}
