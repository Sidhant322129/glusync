import { createElement } from 'react';
import { Coffee, Moon, Pencil, Plus, Sun, Sunrise, Trash2 } from 'lucide-react';
import { TIME_SLOTS } from '../../utils/constants.js';
import { formatDisplayDate } from '../../utils/date.js';

const SLOT_ICONS = {
  morning_fasting: Sunrise,
  after_breakfast: Coffee,
  after_lunch: Sun,
  after_dinner: Moon,
};

export function DailySlots({
  readings = [],
  selectedDate,
  onAddSlot,
  onEditReading,
  onDeleteReading,
}) {
  const bySlot = new Map(readings.map((r) => [r.time_slot, r]));

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {TIME_SLOTS.map(({ value, label }) => {
        const reading = bySlot.get(value);
        const icon = SLOT_ICONS[value] || Sun;

        return (
          <article
            key={value}
            className="glu-card reading-slot-card flex flex-col justify-between p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="glu-badge-mint flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  {createElement(icon, { className: 'h-5 w-5', 'aria-hidden': true })}
                </span>
                <div>
                  <h3 className="glu-text-primary text-sm font-semibold">{label}</h3>
                  <p className="glu-text-muted text-xs">
                    {reading ? formatDisplayDate(reading.reading_date) : 'Not recorded'}
                  </p>
                </div>
              </div>

              {reading ? (
                <div className="text-right">
                  <span className="glu-text-primary tabular-nums text-2xl font-bold">
                    {reading.glucose_value}
                  </span>
                  <span className="glu-text-muted ml-1 text-xs font-medium">mg/dl</span>
                </div>
              ) : (
                <span className="glu-surface-elevated glu-text-muted rounded-full border px-2.5 py-1 text-xs font-medium">
                  Empty
                </span>
              )}
            </div>

            <div
              className="mt-4 flex items-center justify-end gap-2 border-t pt-3"
              style={{ borderColor: 'var(--color-border)' }}
            >
              {reading ? (
                <>
                  <button
                    type="button"
                    onClick={() => onEditReading(reading)}
                    aria-label={`Edit ${label} reading`}
                    className="glu-btn-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteReading(reading)}
                    aria-label={`Delete ${label} reading`}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onAddSlot(value)}
                  className="glu-btn-primary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add reading</span>
                </button>
              )}
            </div>
          </article>
        );
      })}
      {selectedDate && <span className="sr-only">Showing slots for {selectedDate}</span>}
    </div>
  );
}
