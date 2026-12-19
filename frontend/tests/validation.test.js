import { describe, expect, it } from 'vitest';
import { getTodayIst } from '../src/utils/date.js';
import {
  validateReadingForm,
  validateRegisterForm,
} from '../src/utils/validation.js';

describe('GluSync Frontend Validation & Date Utilities', () => {
  const todayIst = getTodayIst();

  it('computes Asia/Kolkata calendar date around IST midnight without UTC shift', () => {
    expect(getTodayIst(new Date('2026-12-16T18:29:59Z'))).toBe('2026-12-16');
    expect(getTodayIst(new Date('2026-12-16T18:30:00Z'))).toBe('2026-12-17');
  });

  it('validates glucose input: empty, <40, >600, fractional, non-numeric, and 40/600 boundaries', () => {
    expect(
      validateReadingForm({ reading_date: todayIst, time_slot: 'morning_fasting', glucose_value: '' }).errors.glucose_value
    ).toBe('Please enter a glucose value.');

    for (const bad of ['-10', '39', '601', '110.5', 'abc']) {
      const res = validateReadingForm({
        reading_date: todayIst,
        time_slot: 'morning_fasting',
        glucose_value: bad,
      });
      expect(res.isValid).toBe(false);
      expect(res.errors.glucose_value).toBe('Value must be between 40 and 600 mg/dl.');
    }

    for (const good of ['40', '41', '599', '600']) {
      const res = validateReadingForm({
        reading_date: todayIst,
        time_slot: 'morning_fasting',
        glucose_value: good,
      });
      expect(res.isValid).toBe(true);
      expect(res.payload.glucose_value).toBe(Number(good));
    }
  });

  it('rejects future dates, invalid slots, duplicate slots, and >4 readings per day', () => {
    const [y, m, d] = todayIst.split('-').map(Number);
    const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);

    const futureRes = validateReadingForm({
      reading_date: tomorrow,
      time_slot: 'morning_fasting',
      glucose_value: '110',
    });
    expect(futureRes.isValid).toBe(false);
    expect(futureRes.errors.reading_date).toBe('Date cannot be in the future.');

    const badSlotRes = validateReadingForm({
      reading_date: todayIst,
      time_slot: 'midnight',
      glucose_value: '110',
    });
    expect(badSlotRes.isValid).toBe(false);

    const dupRes = validateReadingForm(
      { reading_date: todayIst, time_slot: 'after_lunch', glucose_value: '130' },
      { existingReadingsForDate: [{ id: '1', time_slot: 'after_lunch' }] }
    );
    expect(dupRes.isValid).toBe(false);
    expect(dupRes.errors.time_slot).toBe('You already have an After lunch reading for this date.');

    const fullRes = validateReadingForm(
      { reading_date: todayIst, time_slot: 'after_dinner', glucose_value: '130' },
      {
        existingReadingsForDate: [
          { id: '1', time_slot: 'morning_fasting' },
          { id: '2', time_slot: 'after_breakfast' },
          { id: '3', time_slot: 'after_lunch' },
          { id: '4', time_slot: 'after_dinner' },
        ],
      }
    );
    expect(fullRes.isValid).toBe(false);
    expect(fullRes.errors.form).toBe('You can add only 4 readings per day.');
  });

  it('enforces 72 UTF-8 byte password limit on registration', () => {
    const res = validateRegisterForm({
      name: 'Alice',
      email: 'alice@example.com',
      password: `${'a'.repeat(70)}€`,
      confirmPassword: `${'a'.repeat(70)}€`,
    });
    expect(res.isValid).toBe(false);
    expect(res.errors.password).toBe('Password must not exceed 72 UTF-8 bytes.');
  });
});
