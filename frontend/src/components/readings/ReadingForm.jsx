import { useEffect, useState } from 'react';
import { GLUCOSE_MAX, GLUCOSE_MIN, TIME_SLOTS } from '../../utils/constants.js';
import { getTodayIst } from '../../utils/date.js';
import { extractApiError } from '../../utils/errors.js';
import { validateReadingForm } from '../../utils/validation.js';
import { Modal } from '../common/Modal.jsx';

export function ReadingModal({
  isOpen,
  onClose,
  mode = 'create',
  initialReading = null,
  defaultDate,
  defaultSlot = 'morning_fasting',
  existingReadingsForDate = [],
  onSubmit,
}) {
  const [readingDate, setReadingDate] = useState(defaultDate || getTodayIst());
  const [timeSlot, setTimeSlot] = useState(defaultSlot || 'morning_fasting');
  const [glucoseValue, setGlucoseValue] = useState('');
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && initialReading) {
      setReadingDate(initialReading.reading_date);
      setTimeSlot(initialReading.time_slot);
      setGlucoseValue(String(initialReading.glucose_value));
    } else {
      setReadingDate(defaultDate || getTodayIst());
      setTimeSlot(defaultSlot || 'morning_fasting');
      setGlucoseValue('');
    }
    setErrors({});
    setApiError('');
    setSubmitting(false);
  }, [isOpen, mode, initialReading, defaultDate, defaultSlot]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    setApiError('');
    const checkDate =
      mode === 'edit' && initialReading && readingDate !== initialReading.reading_date
        ? []
        : existingReadingsForDate;

    const validation = validateReadingForm(
      {
        reading_date: readingDate,
        time_slot: timeSlot,
        glucose_value: glucoseValue,
      },
      {
        existingReadingsForDate: checkDate,
        editingReadingId: mode === 'edit' ? initialReading?.id : null,
      }
    );

    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});

    let submitPayload = validation.payload;
    if (mode === 'edit' && initialReading) {
      const changed = {};
      if (validation.payload.reading_date !== initialReading.reading_date) {
        changed.reading_date = validation.payload.reading_date;
      }
      if (validation.payload.time_slot !== initialReading.time_slot) {
        changed.time_slot = validation.payload.time_slot;
      }
      if (validation.payload.glucose_value !== initialReading.glucose_value) {
        changed.glucose_value = validation.payload.glucose_value;
      }
      if (Object.keys(changed).length === 0) {
        onClose();
        return;
      }
      submitPayload = changed;
    }

    setSubmitting(true);
    try {
      await onSubmit(submitPayload, initialReading?.id);
      onClose();
    } catch (err) {
      const parsed = extractApiError(err);
      setApiError(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={submitting ? () => {} : onClose}
      title={mode === 'edit' ? 'Edit glucose reading' : 'Add glucose reading'}
      labelledBy="reading-modal-title"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {(apiError || errors.form) && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
          >
            {apiError || errors.form}
          </div>
        )}

        <div>
          <label htmlFor="reading-date-input" className="mb-1.5 block text-sm font-medium text-slate-800">
            Reading date
          </label>
          <input
            id="reading-date-input"
            type="date"
            min="1900-01-01"
            max={getTodayIst()}
            value={readingDate}
            onChange={(e) => setReadingDate(e.target.value)}
            aria-invalid={Boolean(errors.reading_date)}
            aria-describedby={errors.reading_date ? 'reading-date-error' : undefined}
            className="glu-input min-h-[44px] w-full px-3.5 py-2 text-sm"
          />
          {errors.reading_date && (
            <p id="reading-date-error" className="mt-1 text-xs font-medium text-red-700">
              {errors.reading_date}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="reading-slot-select" className="mb-1.5 block text-sm font-medium text-slate-800">
            Time slot
          </label>
          <select
            id="reading-slot-select"
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
            aria-invalid={Boolean(errors.time_slot)}
            aria-describedby={errors.time_slot ? 'reading-slot-error' : undefined}
            className="glu-input min-h-[44px] w-full px-3.5 py-2 text-sm"
          >
            {TIME_SLOTS.map((slot) => (
              <option key={slot.value} value={slot.value}>
                {slot.label}
              </option>
            ))}
          </select>
          {errors.time_slot && (
            <p id="reading-slot-error" className="mt-1 text-xs font-medium text-red-700">
              {errors.time_slot}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="reading-glucose-input" className="mb-1.5 block text-sm font-medium text-slate-800">
            Glucose value (mg/dl)
          </label>
          <input
            id="reading-glucose-input"
            type="number"
            inputMode="numeric"
            min={GLUCOSE_MIN}
            max={GLUCOSE_MAX}
            step={1}
            placeholder="e.g. 110"
            value={glucoseValue}
            onChange={(e) => setGlucoseValue(e.target.value)}
            aria-invalid={Boolean(errors.glucose_value)}
            aria-describedby={errors.glucose_value ? 'reading-glucose-error' : 'reading-glucose-hint'}
            className="glu-input min-h-[44px] w-full px-3.5 py-2 text-sm tabular-nums"
          />
          <p id="reading-glucose-hint" className="mt-1 text-xs text-slate-500">
            Enter a whole number between 40 and 600 mg/dl.
          </p>
          {errors.glucose_value && (
            <p id="reading-glucose-error" className="mt-1 text-xs font-medium text-red-700">
              {errors.glucose_value}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {submitting ? 'Saving...' : mode === 'edit' ? 'Save changes' : 'Save reading'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
