import { useState } from 'react';
import { motion as Motion } from 'motion/react';
import { ArrowRight, CalendarDays, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { DateSelector, ErrorState, StatCardSkeletonGrid } from '../components/common/States.jsx';
import { PageTransition } from '../components/motion/MotionPrimitives.jsx';
import { MOTION_TOKENS } from '../components/motion/motionTokens.js';
import { DailySlots } from '../components/readings/DailySlots.jsx';
import { ReadingModal } from '../components/readings/ReadingForm.jsx';
import { ReportSummaryGrid } from '../components/reports/ReportSummary.jsx';
import { useNotification } from '../context/NotificationContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useReadings } from '../hooks/useReadings.js';
import { useReports } from '../hooks/useReports.js';
import { MAX_READINGS_PER_DAY, TIME_SLOT_LABELS } from '../utils/constants.js';
import { formatDisplayDate, formatPeriodRange, getTodayIst } from '../utils/date.js';
import { extractApiError } from '../utils/errors.js';
import { formatAverage, formatStatValue } from '../utils/format.js';

export function DashboardPage() {
  const { user } = useAuth();
  const { notify } = useNotification();
  const [selectedDate, setSelectedDate] = useState(() => getTodayIst());

  const { dailyReport, mtdReport, prevMonthReport, loading, error, refresh } = useReports({
    date: selectedDate,
    mode: 'all',
  });
  const { addReading, editReading, removeReading } = useReadings({ date: selectedDate });

  const [modalState, setModalState] = useState({
    isOpen: false,
    mode: 'create',
    reading: null,
    defaultSlot: 'morning_fasting',
  });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const dailyReadings = dailyReport?.readings || [];
  const dailyCount = dailyReport?.summary?.count ?? 0;
  const progress = (dailyCount / MAX_READINGS_PER_DAY) * 100;
  const isDayFull = dailyCount >= MAX_READINGS_PER_DAY;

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
    await refresh();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await removeReading(deleteTarget.id);
      notify({ type: 'success', message: 'Reading deleted successfully.' });
      setDeleteTarget(null);
      await refresh();
    } catch (err) {
      const parsed = extractApiError(err);
      notify({ type: 'error', message: parsed.message });
      if (parsed.status === 404) {
        setDeleteTarget(null);
        await refresh();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <PageTransition className="space-y-6">
      {/* Welcome Banner */}
      <section className="glu-welcome-banner p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-100">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Today (IST): {formatDisplayDate(getTodayIst())}</span>
            </p>
            <h2 className="mt-1.5 truncate text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Welcome back, {user?.name}
            </h2>
            <p className="mt-1 text-sm text-teal-50">
              Keep your daily glucose readings organized across your four daily time slots.
            </p>
          </div>

          <div className="w-full max-w-xs rounded-2xl bg-white/10 p-4 backdrop-blur-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-teal-50">
              <span>Daily logging progress</span>
              <span className="tabular-nums">{dailyCount}/4 recorded</span>
            </div>
            <div
              className="glu-progress-track mt-2.5 h-2.5 w-full"
              role="progressbar"
              aria-label="Daily reading completion"
              aria-valuenow={dailyCount}
              aria-valuemin={0}
              aria-valuemax={MAX_READINGS_PER_DAY}
            >
              <Motion.div
                className="glu-progress-fill h-full"
                initial={false}
                animate={{ width: `${progress}%` }}
                transition={{ duration: MOTION_TOKENS.standardDuration, ease: MOTION_TOKENS.ease }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Date Selector & Quick Action */}
      <section className="dashboard-animate flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <DateSelector
          id="dashboard-date"
          value={selectedDate}
          onChange={setSelectedDate}
        />

        <button
          type="button"
          onClick={() => openCreateModal()}
          disabled={isDayFull}
          className="glu-btn-primary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{isDayFull ? 'Daily limit reached (4/4)' : 'Add reading'}</span>
        </button>
      </section>

      {isDayFull && (
        <div className="glu-badge-mint rounded-xl px-4 py-2.5 text-xs font-medium">
          All four daily slots are recorded for {formatDisplayDate(selectedDate)}. You can still
          edit or delete any existing reading below.
        </div>
      )}

      {error && <ErrorState message={error} onRetry={refresh} />}

      {loading && !error && <StatCardSkeletonGrid count={4} />}

      {!loading && !error && dailyReport && (
        <>
          <section aria-labelledby="daily-stats-heading" className="dashboard-animate space-y-3">
            <h3 id="daily-stats-heading" className="glu-text-primary text-base font-semibold">
              Daily Summary · {formatDisplayDate(selectedDate)}
            </h3>
            <ReportSummaryGrid summary={dailyReport.summary} isDaily />
          </section>

          <section aria-labelledby="daily-slots-heading" className="dashboard-animate space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="daily-slots-heading" className="glu-text-primary text-base font-semibold">
                Daily Reading Slots
              </h3>
              <Link
                to="/readings"
                className="glu-text-accent inline-flex items-center gap-1 text-xs font-semibold hover:underline"
              >
                <span>Manage all readings</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <DailySlots
              readings={dailyReadings}
              selectedDate={selectedDate}
              onAddSlot={openCreateModal}
              onEditReading={openEditModal}
              onDeleteReading={setDeleteTarget}
            />
          </section>

          {/* Month-to-Date & Previous-Month Overview */}
          <section aria-labelledby="monthly-overview-heading" className="dashboard-animate space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="monthly-overview-heading" className="glu-text-primary text-base font-semibold">
                Monthly Overviews
              </h3>
              <Link
                to="/reports"
                className="glu-text-accent inline-flex items-center gap-1 text-xs font-semibold hover:underline"
              >
                <span>Open detailed reports</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {[
                {
                  title: 'Month-to-Date',
                  report: mtdReport,
                  note: 'First day of selected month through selected date',
                },
                {
                  title: 'Previous Calendar Month',
                  report: prevMonthReport,
                  note: 'Entire calendar month preceding the selected month',
                },
              ].map(({ title, report, note }) => (
                <article key={title} className="glu-card p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="glu-text-primary text-sm font-semibold">{title}</h4>
                    <span className="glu-text-muted text-xs">
                      {formatPeriodRange(report?.period?.startDate, report?.period?.endDate)}
                    </span>
                  </div>
                  <p className="glu-text-muted mt-0.5 text-xs">{note}</p>

                  <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <dt className="glu-text-muted text-xs">Highest</dt>
                      <dd className="glu-text-primary tabular-nums text-lg font-bold">
                        {formatStatValue(report?.summary?.highest)}
                      </dd>
                    </div>
                    <div>
                      <dt className="glu-text-muted text-xs">Lowest</dt>
                      <dd className="glu-text-primary tabular-nums text-lg font-bold">
                        {formatStatValue(report?.summary?.lowest)}
                      </dd>
                    </div>
                    <div>
                      <dt className="glu-text-muted text-xs">Average</dt>
                      <dd className="glu-text-primary tabular-nums text-lg font-bold">
                        {formatAverage(report?.summary?.average)}
                      </dd>
                    </div>
                    <div>
                      <dt className="glu-text-muted text-xs">Count</dt>
                      <dd className="glu-text-primary tabular-nums text-lg font-bold">
                        {report?.summary?.count ?? 0}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          </section>
        </>
      )}

      <ReadingModal
        isOpen={modalState.isOpen}
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
        mode={modalState.mode}
        initialReading={modalState.reading}
        defaultDate={selectedDate}
        defaultSlot={modalState.defaultSlot}
        existingReadingsForDate={dailyReadings}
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
