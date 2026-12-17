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
        const Icon = SLOT_ICONS[value] || Sun;

        return (
          <article
            key={value}
            className="glu-card reading-slot-card flex flex-col justify-between p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{label}</h3>
                  <p className="text-xs text-slate-500">
                    {reading ? formatDisplayDate(reading.reading_date) : 'Not recorded'}
                  </p>
                </div>
              </div>

              {reading ? (
                <div className="text-right">
                  <span className="tabular-nums text-2xl font-bold text-slate-900">
                    {reading.glucose_value}
                  </span>
                  <span className="ml-1 text-xs font-medium text-slate-500">mg/dl</span>
                </div>
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  Empty
                </span>
              )}
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              {reading ? (
                <>
                  <button
                    type="button"
                    onClick={() => onEditReading(reading)}
                    aria-label={`Edit ${label} reading`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteReading(reading)}
                    aria-label={`Delete ${label} reading`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onAddSlot(value)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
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
