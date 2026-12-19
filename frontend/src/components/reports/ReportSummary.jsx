import { createElement } from 'react';
import { Activity, ArrowDown, ArrowUp, Hash } from 'lucide-react';
import { AnimatedNumber, StaggerContainer, StaggerItem } from '../motion/MotionPrimitives.jsx';

export function StatCard({ label, value, numericValue = null, decimals = 0, suffix = '', unit = '', icon = Activity }) {
  const hasNumeric = numericValue !== null && numericValue !== undefined && !Number.isNaN(Number(numericValue));

  return (
    <div className="glu-stat-card glu-card-interactive stat-card p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="glu-text-muted text-xs font-semibold uppercase tracking-wider">
          {label}
        </span>
        <span className="glu-badge-mint flex h-8 w-8 items-center justify-center rounded-lg">
          {createElement(icon, { className: 'h-4 w-4', 'aria-hidden': true })}
        </span>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="glu-text-primary glu-metric-value">
          {hasNumeric ? (
            <AnimatedNumber value={numericValue} decimals={decimals} suffix={suffix} />
          ) : (
            value
          )}
        </span>
        {unit && (hasNumeric || value !== '—') && (
          <span className="glu-text-muted text-xs font-medium">{unit}</span>
        )}
      </div>
    </div>
  );
}

export function ReportSummaryGrid({ summary, isDaily = false }) {
  const count = summary?.count ?? 0;

  return (
    <StaggerContainer className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StaggerItem>
        <StatCard
          label="Highest"
          value="—"
          numericValue={summary?.highest}
          decimals={0}
          unit="mg/dl"
          icon={ArrowUp}
        />
      </StaggerItem>
      <StaggerItem>
        <StatCard
          label="Lowest"
          value="—"
          numericValue={summary?.lowest}
          decimals={0}
          unit="mg/dl"
          icon={ArrowDown}
        />
      </StaggerItem>
      <StaggerItem>
        <StatCard
          label="Average"
          value="—"
          numericValue={summary?.average}
          decimals={1}
          unit="mg/dl"
          icon={Activity}
        />
      </StaggerItem>
      <StaggerItem>
        <StatCard
          label={isDaily ? 'Daily Readings' : 'Total Readings'}
          value={isDaily ? `${count}/4` : String(count)}
          numericValue={count}
          decimals={0}
          suffix={isDaily ? '/4' : ''}
          icon={Hash}
        />
      </StaggerItem>
    </StaggerContainer>
  );
}
