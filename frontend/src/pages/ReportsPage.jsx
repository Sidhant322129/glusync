import { useState } from 'react';
import { motion as Motion } from 'motion/react';
import { BarChart3, CalendarRange } from 'lucide-react';
import {
  DateSelector,
  EmptyState,
  ErrorState,
  StatCardSkeletonGrid,
} from '../components/common/States.jsx';
import { PageTransition } from '../components/motion/MotionPrimitives.jsx';
import { MOTION_TOKENS } from '../components/motion/motionTokens.js';
import { ReportSummaryGrid } from '../components/reports/ReportSummary.jsx';
import { useReports } from '../hooks/useReports.js';
import { GLUCOSE_MAX, TIME_SLOTS } from '../utils/constants.js';
import { formatDisplayDate, formatPeriodRange, getTodayIst } from '../utils/date.js';

const REPORT_TABS = [
  {
    id: 'daily',
    label: 'Daily',
    description: 'Readings and summary statistics for the selected calendar date.',
  },
  {
    id: 'month-to-date',
    label: 'Month-to-Date',
    description:
      'Summary from the first day of the selected calendar month through the selected date.',
  },
  {
    id: 'previous-month',
    label: 'Previous Month',
    description:
      'Summary for the entire previous calendar month relative to the selected date.',
  },
];

function DailySlotBarChart({ dailyBySlot }) {
  const [hoveredSlot, setHoveredSlot] = useState(null);
  const maxScale = GLUCOSE_MAX;
  const ticks = [0, 150, 300, 450, 600];

  return (
    <section aria-labelledby="daily-chart-heading" className="glu-card p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 id="daily-chart-heading" className="glu-h2 glu-text-primary">
          Daily Reading Distribution (mg/dl)
        </h3>
        <span className="glu-text-muted text-xs">
          {hoveredSlot
            ? `${hoveredSlot.label}: ${hoveredSlot.value} mg/dl`
            : 'Neutral scale · 0–600 mg/dl'}
        </span>
      </div>

      <div className="relative space-y-3" role="img" aria-label="Daily glucose values by time slot">
        {TIME_SLOTS.map(({ value, label }) => {
          const reading = dailyBySlot.get(value);
          const pct = reading ? Math.min(100, Math.round((reading.glucose_value / maxScale) * 100)) : 0;

          return (
            <div
              key={value}
              onMouseEnter={() =>
                reading && setHoveredSlot({ label, value: reading.glucose_value })
              }
              onMouseLeave={() => setHoveredSlot(null)}
              className="grid grid-cols-1 gap-1.5 sm:grid-cols-[150px_1fr_84px] sm:items-center sm:gap-3"
            >
              <span className="glu-text-primary text-xs font-medium">{label}</span>
              <div
                className="glu-surface-elevated h-3.5 w-full overflow-hidden rounded-full border"
                style={{ borderColor: 'var(--color-border)' }}
              >
                {reading && (
                  <Motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.4, ease: MOTION_TOKENS.ease }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: 'var(--color-accent)' }}
                  />
                )}
              </div>
              <span className="glu-text-muted tabular-nums text-right text-xs font-semibold">
                {reading ? `${reading.glucose_value} mg/dl` : '—'}
              </span>
            </div>
          );
        })}

        <div
          className="glu-text-muted hidden justify-between border-t pt-2 text-[11px] tabular-nums sm:flex sm:pl-[162px] sm:pr-[84px]"
          style={{ borderColor: 'var(--color-border)' }}
        >
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ReportsPage() {
  const [selectedDate, setSelectedDate] = useState(() => getTodayIst());
  const [activeTab, setActiveTab] = useState('daily');

  const { dailyReport, mtdReport, prevMonthReport, loading, error, refresh } = useReports({
    date: selectedDate,
    mode: activeTab,
  });

  const activeReport =
    activeTab === 'daily'
      ? dailyReport
      : activeTab === 'month-to-date'
        ? mtdReport
        : prevMonthReport;

  const tabMeta = REPORT_TABS.find((t) => t.id === activeTab);
  const dailyBySlot = new Map((activeReport?.readings || []).map((r) => [r.time_slot, r]));

  return (
    <PageTransition className="space-y-6">
      <div>
        <h2 className="glu-h1 glu-text-primary">Glucose Reports</h2>
        <p className="glu-text-muted mt-1 text-sm">
          Review daily, month-to-date, and previous calendar month summaries.
        </p>
      </div>

      {/* Controls */}
      <section className="glu-card flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <DateSelector id="reports-date" value={selectedDate} onChange={setSelectedDate} />

        <div
          role="tablist"
          aria-label="Report period"
          className="glu-theme-switcher inline-flex flex-wrap gap-1.5 rounded-xl p-1"
        >
          {REPORT_TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-[40px] cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                  selected ? 'glu-theme-option-active' : 'glu-theme-option'
                }`}
              >
                {selected && (
                  <Motion.span
                    layoutId="report-tab-indicator"
                    transition={{ duration: MOTION_TOKENS.microDuration, ease: MOTION_TOKENS.ease }}
                    className="absolute inset-0 -z-10 rounded-lg shadow-xs"
                    style={{ backgroundColor: 'var(--color-surface)' }}
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {error && <ErrorState message={error} onRetry={refresh} />}
      {loading && !error && <StatCardSkeletonGrid count={4} />}

      {!loading && !error && activeReport && (
        <div role="tabpanel" className="space-y-6">
          <section className="glu-card p-4 sm:p-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="glu-text-primary flex items-center gap-2 text-sm font-semibold">
                <CalendarRange className="glu-text-accent h-4 w-4" aria-hidden="true" />
                <span>
                  Period:{' '}
                  {formatPeriodRange(
                    activeReport.period?.startDate,
                    activeReport.period?.endDate
                  )}
                </span>
              </div>
              <span className="glu-text-muted text-xs">{tabMeta?.description}</span>
            </div>
          </section>

          <ReportSummaryGrid summary={activeReport.summary} isDaily={activeTab === 'daily'} />

          {activeReport.summary?.count === 0 && (
            <EmptyState
              icon={BarChart3}
              title="No readings available for this period."
              description={`No glucose readings were recorded between ${formatDisplayDate(activeReport.period?.startDate)} and ${formatDisplayDate(activeReport.period?.endDate)}.`}
            />
          )}

          {activeTab === 'daily' && (
            <>
              {activeReport.summary?.count > 0 && <DailySlotBarChart dailyBySlot={dailyBySlot} />}

              <section aria-labelledby="daily-report-breakdown" className="space-y-3">
                <h3 id="daily-report-breakdown" className="glu-text-primary text-base font-semibold">
                  Readings by Time Slot · {formatDisplayDate(activeReport.selectedDate)}
                </h3>
                <div className="glu-card overflow-hidden">
                  <ul className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                    {TIME_SLOTS.map(({ value, label }) => {
                      const reading = dailyBySlot.get(value);
                      return (
                        <li
                          key={value}
                          className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5"
                          style={{ borderColor: 'var(--color-border)' }}
                        >
                          <span className="glu-text-primary text-sm font-medium">{label}</span>
                          {reading ? (
                            <span className="glu-text-primary tabular-nums text-base font-bold">
                              {reading.glucose_value}{' '}
                              <span className="glu-text-muted text-xs font-medium">mg/dl</span>
                            </span>
                          ) : (
                            <span className="glu-text-muted text-xs font-medium">Not recorded</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </PageTransition>
  );
}
