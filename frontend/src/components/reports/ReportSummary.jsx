import { createElement } from 'react';
import { Activity, ArrowDown, ArrowUp, Hash } from 'lucide-react';
import { formatAverage, formatStatValue } from '../../utils/format.js';

export function StatCard({ label, value, unit = '', icon = Activity }) {
  return (
    <div className="glu-stat-card stat-card p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          {createElement(icon, { className: 'h-4 w-4', 'aria-hidden': true })}
        </span>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="tabular-nums text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {value}
        </span>
        {unit && value !== '—' && (
          <span className="text-xs font-medium text-slate-500">{unit}</span>
        )}
      </div>
    </div>
  );
}

export function ReportSummaryGrid({ summary, isDaily = false }) {
  const countText = isDaily ? `${summary?.count ?? 0}/4` : String(summary?.count ?? 0);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Highest"
        value={formatStatValue(summary?.highest)}
        unit="mg/dl"
        icon={ArrowUp}
      />
      <StatCard
        label="Lowest"
        value={formatStatValue(summary?.lowest)}
        unit="mg/dl"
        icon={ArrowDown}
      />
      <StatCard
        label="Average"
        value={formatAverage(summary?.average)}
        unit="mg/dl"
        icon={Activity}
      />
      <StatCard
        label={isDaily ? 'Daily Readings' : 'Total Readings'}
        value={countText}
        icon={Hash}
      />
    </div>
  );
}
