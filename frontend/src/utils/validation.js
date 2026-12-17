import {
  GLUCOSE_MAX,
  GLUCOSE_MIN,
  MAX_READINGS_PER_DAY,
  PERMITTED_SLOTS,
  TIME_SLOT_LABELS,
} from './constants.js';
import { isFutureIstDate, isValidCalendarDate } from './date.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getUtf8ByteLength(value) {
  return new TextEncoder().encode(value).length;
}

export function formatDuplicateSlotMessage(slot) {
  const label = TIME_SLOT_LABELS[slot] || slot;
  const article = slot === 'morning_fasting' ? 'a' : 'an';
  return `You already have ${article} ${label} reading for this date.`;
}

export function validateLoginForm({ email, password }) {
  const errors = {};
  const trimmedEmail = (email || '').trim().toLowerCase();

  if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 254) {
    errors.email = 'Please enter a valid email address.';
  }
  if (!password) {
    errors.password = 'Password is required.';
  } else if (getUtf8ByteLength(password) > 72) {
    errors.password = 'Password must not exceed 72 UTF-8 bytes.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalized: { email: trimmedEmail, password },
  };
}

export function validateRegisterForm({ name, email, password, confirmPassword }) {
  const errors = {};
  const trimmedName = (name || '').trim();
  const trimmedEmail = (email || '').trim().toLowerCase();

  if (!trimmedName) {
    errors.name = 'Name is required.';
  } else if (trimmedName.length > 100) {
    errors.name = 'Name must be at most 100 characters.';
  }

  if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail) || trimmedEmail.length > 254) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password || password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  } else if (getUtf8ByteLength(password) > 72) {
    errors.password = 'Password must not exceed 72 UTF-8 bytes.';
  }

  if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalized: {
      name: trimmedName,
      email: trimmedEmail,
      password,
    },
  };
}

/**
 * Validates reading form inputs in exact Kenpath assignment order:
 * 1. Required glucose value
 * 2. Valid numeric whole-number input
 * 3. Range 40–600 inclusive
 * 4. Valid reading date
 * 5. No future IST date
 * 6. Valid time slot
 * 7. Optional client-side duplicate/capacity check (excluding edited reading)
 */
export function validateReadingForm(
  { reading_date, time_slot, glucose_value },
  { existingReadingsForDate = [], editingReadingId = null } = {}
) {
  const errors = {};
  const rawGlucose =
    glucose_value === null || glucose_value === undefined ? '' : String(glucose_value).trim();

  let parsedGlucose = null;

  if (rawGlucose === '') {
    errors.glucose_value = 'Please enter a glucose value.';
  } else if (!/^-?\d+(\.\d+)?$/.test(rawGlucose)) {
    errors.glucose_value = 'Value must be between 40 and 600 mg/dl.';
  } else {
    const num = Number(rawGlucose);
    if (!Number.isInteger(num) || num < GLUCOSE_MIN || num > GLUCOSE_MAX) {
      errors.glucose_value = 'Value must be between 40 and 600 mg/dl.';
    } else {
      parsedGlucose = num;
    }
  }

  if (!isValidCalendarDate(reading_date)) {
    errors.reading_date = 'Please select a valid calendar date.';
  } else if (isFutureIstDate(reading_date)) {
    errors.reading_date = 'Date cannot be in the future.';
  }

  if (!PERMITTED_SLOTS.includes(time_slot)) {
    errors.time_slot = 'Please select a valid time slot.';
  }

  if (!errors.reading_date && !errors.time_slot && existingReadingsForDate.length > 0) {
    const otherReadings = existingReadingsForDate.filter((r) => r.id !== editingReadingId);
    if (otherReadings.length >= MAX_READINGS_PER_DAY) {
      errors.form = 'You can add only 4 readings per day.';
    } else if (otherReadings.some((r) => r.time_slot === time_slot)) {
      errors.time_slot = formatDuplicateSlotMessage(time_slot);
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    payload: {
      reading_date,
      time_slot,
      glucose_value: parsedGlucose,
    },
  };
}
