import { useRef, useState } from 'react';
import { BarChart3, CalendarRange } from 'lucide-react';
import {
  DateSelector,
  EmptyState,
  ErrorState,
  StatCardSkeletonGrid,
} from '../components/common/States.jsx';
import { ReportSummaryGrid } from '../components/reports/ReportSummary.jsx';
import { useStaggerEntrance } from '../hooks/useAnimations.js';
import { useReports } from '../hooks/useReports.js';
import { TIME_SLOTS } from '../utils/constants.js';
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

export function ReportsPage() {
  const [selectedDate, setSelectedDate] = useState(() => getTodayIst());
  const [activeTab, setActiveTab] = useState('daily');

  const { dailyReport, mtdReport, prevMonthReport, loading, error, refresh } = useReports({
    date: selectedDate,
    mode: activeTab,
  });

  const rootRef = useRef(null);
  useStaggerEntrance(rootRef, '.stat-card', [loading, activeTab, selectedDate]);

  const activeReport =
    activeTab === 'daily'
      ? dailyReport
      : activeTab === 'month-to-date'
        ? mtdReport
        : prevMonthReport;

  const tabMeta = REPORT_TABS.find((t) => t.id === activeTab);
  const dailyBySlot = new Map((activeReport?.readings || []).map((r) => [r.time_slot, r]));

  return (
    <div ref={rootRef} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Glucose Reports</h2>
        <p className="mt-1 text-sm text-slate-600">
          Review daily, month-to-date, and previous calendar month summaries.
        </p>
      </div>

      {/* Controls */}
      <section className="glu-card flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <DateSelector id="reports-date" value={selectedDate} onChange={setSelectedDate} />

        <div
          role="tablist"
          aria-label="Report period"
          className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1"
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
                className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                  selected
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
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
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <CalendarRange className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span>
                  Period:{' '}
                  {formatPeriodRange(
                    activeReport.period?.startDate,
                    activeReport.period?.endDate
                  )}
                </span>
              </div>
              <span className="text-xs text-slate-500">{tabMeta?.description}</span>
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
            <section aria-labelledby="daily-report-breakdown" className="space-y-3">
              <h3 id="daily-report-breakdown" className="text-base font-semibold text-slate-900">
                Readings by Time Slot · {formatDisplayDate(activeReport.selectedDate)}
              </h3>
              <div className="glu-card overflow-hidden">
                <ul className="divide-y divide-slate-100">
                  {TIME_SLOTS.map(({ value, label }) => {
                    const reading = dailyBySlot.get(value);
                    return (
                      <li
                        key={value}
                        className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5"
                      >
                        <span className="text-sm font-medium text-slate-800">{label}</span>
                        {reading ? (
                          <span className="tabular-nums text-base font-bold text-slate-900">
                            {reading.glucose_value}{' '}
                            <span className="text-xs font-medium text-slate-500">mg/dl</span>
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-slate-500">Not recorded</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
