import { env } from '../config/env.js';

const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns today's calendar date (YYYY-MM-DD) in the configured application timezone.
 * Avoids UTC conversion bugs and dependence on the host machine's local timezone.
 * @param {string} [timeZone]
 * @param {Date} [now]
 * @returns {string}
 */
export function getTodayInTimezone(timeZone = env.appTimezone, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Validates that a string is in exact YYYY-MM-DD format and represents a real Gregorian date.
 * Rejects years outside 1900–9999 to avoid Date.UTC two-digit year quirks (0–99 -> 1900–1999).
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
 * Checks whether a valid YYYY-MM-DD date string is after today's calendar date in IST.
 * @param {string} dateStr
 * @param {string} [timeZone]
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isFutureDate(dateStr, timeZone = env.appTimezone, now = new Date()) {
  return dateStr > getTodayInTimezone(timeZone, now);
}

function formatDateParts(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Computes inclusive calendar startDate and endDate for daily, month-to-date,
 * and previous-month reports from a validated YYYY-MM-DD selectedDate.
 * @param {'daily' | 'month-to-date' | 'previous-month'} reportType
 * @param {string} selectedDate
 * @returns {{ startDate: string, endDate: string }}
 */
export function getReportDateRange(reportType, selectedDate) {
  if (!isValidCalendarDate(selectedDate)) {
    throw new Error('Invalid selectedDate for report range calculation.');
  }

  const [year, month] = selectedDate.split('-').map(Number);

  if (reportType === 'daily') {
    return { startDate: selectedDate, endDate: selectedDate };
  }

  if (reportType === 'month-to-date') {
    return {
      startDate: formatDateParts(year, month, 1),
      endDate: selectedDate,
    };
  }

  if (reportType === 'previous-month') {
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const daysInPrevMonth = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();

    return {
      startDate: formatDateParts(prevYear, prevMonth, 1),
      endDate: formatDateParts(prevYear, prevMonth, daysInPrevMonth),
    };
  }

  throw new Error(`Unsupported report type: ${reportType}`);
}
