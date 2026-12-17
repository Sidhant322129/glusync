import { z } from 'zod';
import { isFutureDate, isValidCalendarDate } from '../utils/date.js';

export const TIME_SLOT_LABELS = {
  morning_fasting: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};

export const PERMITTED_SLOTS = Object.keys(TIME_SLOT_LABELS);

/**
 * Formats the assignment-specified duplicate slot conflict message.
 * @param {string} slot
 * @returns {string}
 */
export function formatDuplicateSlotMessage(slot) {
  const label = TIME_SLOT_LABELS[slot] || slot;
  const article = slot === 'morning_fasting' ? 'a' : 'an';
  return `You already have ${article} ${label} reading for this date.`;
}

const glucoseValueSchema = z.any().superRefine((val, ctx) => {
  if (val === undefined || val === null || val === '') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Please enter a glucose value.',
    });
    return;
  }

  if (
    typeof val !== 'number' ||
    !Number.isFinite(val) ||
    !Number.isInteger(val) ||
    val < 40 ||
    val > 600
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Value must be between 40 and 600 mg/dl.',
    });
  }
});

const readingDateSchema = z
  .string({
    required_error: 'Reading date is required.',
    invalid_type_error: 'Reading date must be a YYYY-MM-DD string.',
  })
  .refine(
    isValidCalendarDate,
    'Invalid reading date. Expected a valid YYYY-MM-DD calendar date.'
  )
  .refine((val) => !isFutureDate(val), 'Date cannot be in the future.');

const timeSlotSchema = z.enum(
  ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'],
  {
    errorMap: () => ({ message: 'Invalid time slot.' }),
  }
);

export const createReadingSchema = z
  .object({
    reading_date: readingDateSchema,
    time_slot: timeSlotSchema,
    glucose_value: glucoseValueSchema,
  })
  .strict();

export const updateReadingSchema = z
  .object({
    reading_date: readingDateSchema.optional(),
    time_slot: timeSlotSchema.optional(),
    glucose_value: glucoseValueSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field (reading_date, time_slot, or glucose_value) must be provided.',
  });

export const readingIdParamSchema = z
  .object({
    id: z.string().uuid('Invalid reading ID.'),
  })
  .strict();

export const listReadingsQuerySchema = z
  .object({
    date: z
      .string()
      .refine(
        isValidCalendarDate,
        'Invalid date filter. Expected a valid YYYY-MM-DD calendar date.'
      )
      .optional(),
  })
  .strict();
