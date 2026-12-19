import { useState } from 'react';
import { ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import {
  DateSelector,
  EmptyState,
  ErrorState,
  StatCardSkeletonGrid,
} from '../components/common/States.jsx';
import { PageTransition } from '../components/motion/MotionPrimitives.jsx';
import { DailySlots } from '../components/readings/DailySlots.jsx';
import { ReadingModal } from '../components/readings/ReadingForm.jsx';
import { useNotification } from '../context/NotificationContext.jsx';
import { useReadings } from '../hooks/useReadings.js';
import { MAX_READINGS_PER_DAY, TIME_SLOT_LABELS } from '../utils/constants.js';
import { formatDisplayDate, getTodayIst } from '../utils/date.js';
import { extractApiError } from '../utils/errors.js';

export function ReadingsPage() {
  const { notify } = useNotification();
  const [selectedDate, setSelectedDate] = useState(() => getTodayIst());

  const {
    readings: dayReadings,
    loading: dayLoading,
    error: dayError,
    refresh: refreshDay,
    addReading,
    editReading,
    removeReading,
  } = useReadings({ date: selectedDate });

  const {
    readings: allReadings,
    loading: allLoading,
    error: allError,
    refresh: refreshAll,
  } = useReadings();

  const [modalState, setModalState] = useState({
    isOpen: false,
    mode: 'create',
    reading: null,
    defaultSlot: 'morning_fasting',
  });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const isDayFull = dayReadings.length >= MAX_READINGS_PER_DAY;

  const openCreateModal = (slot = 'morning_fasting') => {
    setModalState({
      isOpen: true,
      mode: 'create',
      reading: null,
      defaultSlot: slot,
    });
  };

  const openEditModal = (reading) => {
    setModalState({
      isOpen: true,
      mode: 'edit',
      reading,
      defaultSlot: reading.time_slot,
    });
  };

  const handleSaveReading = async (payload, readingId) => {
    if (modalState.mode === 'edit' && readingId) {
      await editReading(readingId, payload);
      notify({ type: 'success', message: 'Reading updated successfully.' });
    } else {
      await addReading(payload);
      notify({ type: 'success', message: 'Reading added successfully.' });
    }
    await Promise.all([refreshDay(), refreshAll()]);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await removeReading(deleteTarget.id);
      notify({ type: 'success', message: 'Reading deleted successfully.' });
      setDeleteTarget(null);
      await Promise.all([refreshDay(), refreshAll()]);
    } catch (err) {
      const parsed = extractApiError(err);
      notify({ type: 'error', message: parsed.message });
      if (parsed.status === 404) {
        setDeleteTarget(null);
        await Promise.all([refreshDay(), refreshAll()]);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="glu-h1 glu-text-primary">Glucose Readings</h2>
          <p className="glu-text-muted mt-1 text-sm">
            View, add, edit, or delete readings across the four daily time slots.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          disabled={isDayFull}
          className="glu-btn-primary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{isDayFull ? 'Daily limit reached (4/4)' : 'Add reading'}</span>
        </button>
      </div>

      <section className="glu-card p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <DateSelector id="readings-date" value={selectedDate} onChange={setSelectedDate} />
          <span className="glu-text-muted tabular-nums text-xs font-semibold">
            {dayReadings.length}/4 slots recorded
          </span>
        </div>
      </section>

      {isDayFull && (
        <div className="glu-badge-mint rounded-xl px-4 py-2.5 text-xs font-medium">
          You have recorded all 4 permitted slots for {formatDisplayDate(selectedDate)}. Existing
          readings remain editable and deletable.
        </div>
      )}

      {dayError && <ErrorState message={dayError} onRetry={refreshDay} />}
      {dayLoading && !dayError && <StatCardSkeletonGrid count={4} />}

      {!dayLoading && !dayError && (
        <DailySlots
          readings={dayReadings}
          selectedDate={selectedDate}
          onAddSlot={openCreateModal}
          onEditReading={openEditModal}
          onDeleteReading={setDeleteTarget}
        />
      )}

      {/* All Recorded Readings History */}
      <section aria-labelledby="all-readings-heading" className="space-y-3 pt-2">
        <h3 id="all-readings-heading" className="glu-text-primary text-base font-semibold">
          All Recorded Readings
        </h3>

        {allError && <ErrorState message={allError} onRetry={refreshAll} />}

        {!allLoading && !allError && allReadings.length === 0 && (
          <EmptyState
            icon={ClipboardList}
            title="No readings recorded yet"
            description="Start by adding your first glucose reading for today or an earlier date."
            action={
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="glu-btn-primary inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add your first reading</span>
              </button>
            }
          />
        )}

        {!allLoading && !allError && allReadings.length > 0 && (
          <div className="glu-card overflow-hidden">
            <ul className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
              {allReadings.map((reading) => {
                const slotLabel = TIME_SLOT_LABELS[reading.time_slot] || reading.time_slot;
                return (
                  <li
                    key={reading.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <div>
                      <p className="glu-text-primary text-sm font-semibold">{slotLabel}</p>
                      <p className="glu-text-muted text-xs">
                        {formatDisplayDate(reading.reading_date)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <span className="glu-text-primary tabular-nums text-lg font-bold">
                        {reading.glucose_value}{' '}
                        <span className="glu-text-muted text-xs font-medium">mg/dl</span>
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(reading)}
                          aria-label={`Edit ${slotLabel} reading on ${reading.reading_date}`}
                          className="glu-btn-secondary inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(reading)}
                          aria-label={`Delete ${slotLabel} reading on ${reading.reading_date}`}
                          className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <ReadingModal
        isOpen={modalState.isOpen}
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
        mode={modalState.mode}
        initialReading={modalState.reading}
        defaultDate={selectedDate}
        defaultSlot={modalState.defaultSlot}
        existingReadingsForDate={dayReadings}
        onSubmit={handleSaveReading}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete glucose reading"
        message={
          deleteTarget
            ? `Delete your ${TIME_SLOT_LABELS[deleteTarget.time_slot] || deleteTarget.time_slot} reading for ${formatDisplayDate(deleteTarget.reading_date)}?`
            : ''
        }
      />
    </PageTransition>
  );
}
