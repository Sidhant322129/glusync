export const APP_NAME = 'GluSync';
export const APP_TAGLINE = 'Stay in sync with your health.';
export const APP_TIMEZONE = 'Asia/Kolkata';

export const APP_DISCLAIMER =
  'GluSync is a hiring-assignment demonstration application, not a clinically validated medical system.';

export const DEMO_CREDENTIALS = {
  email: 'demo@example.com',
  password: 'GluSyncDemo@2026',
};

export const TIME_SLOTS = [
  { value: 'morning_fasting', label: 'Morning (fasting)' },
  { value: 'after_breakfast', label: 'After breakfast' },
  { value: 'after_lunch', label: 'After lunch' },
  { value: 'after_dinner', label: 'After dinner' },
];

export const TIME_SLOT_LABELS = Object.fromEntries(
  TIME_SLOTS.map((slot) => [slot.value, slot.label])
);

export const PERMITTED_SLOTS = TIME_SLOTS.map((slot) => slot.value);

export const GLUCOSE_MIN = 40;
export const GLUCOSE_MAX = 600;
export const MAX_READINGS_PER_DAY = 4;
export const API_TIMEOUT_MS = 10000;
