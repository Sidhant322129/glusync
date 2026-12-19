import { createElement } from 'react';
import { AlertTriangle, Calendar, FileText, Loader2, RefreshCw } from 'lucide-react';
import { getTodayIst } from '../../utils/date.js';

export function LoadingSpinner({ label = 'Loading...', size = 'md' }) {
  const dim = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <span className="inline-flex items-center gap-2" role="status" aria-live="polite">
      <Loader2 className={`${dim} animate-spin`} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function FullPageLoader({ label = 'Loading GluSync...' }) {
  return (
    <div
      className="glu-page-bg glu-text-muted flex min-h-screen flex-col items-center justify-center gap-3 p-6"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="glu-text-accent h-8 w-8 animate-spin" aria-hidden="true" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function StatCardSkeletonGrid({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="glu-stat-card p-5">
          <div className="glu-skeleton mb-3 h-4 w-24" />
          <div className="glu-skeleton h-8 w-20" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon = FileText,
  title = 'No readings recorded',
  description = 'No readings available for this period.',
  action = null,
}) {
  return (
    <div className="glu-card flex flex-col items-center justify-center px-6 py-10 text-center">
      <span className="glu-badge-mint mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
        {createElement(icon, { className: 'h-6 w-6', 'aria-hidden': true })}
      </span>
      <h3 className="glu-text-primary text-base font-semibold">{title}</h3>
      <p className="glu-text-muted mt-1 max-w-md text-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message = 'Something went wrong. Please try again.',
  onRetry = null,
}) {
  return (
    <div
      role="alert"
      className="glu-card glu-alert-error flex flex-col items-center justify-center px-6 py-8 text-center"
    >
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="glu-text-primary text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-sm">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="glu-btn-primary mt-4 inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}

export function DateSelector({
  id = 'selected-date',
  label = 'Selected Date (IST)',
  value,
  onChange,
  max = getTodayIst(),
}) {
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
      <label
        htmlFor={id}
        className="glu-text-primary inline-flex items-center gap-1.5 text-sm font-medium"
      >
        <Calendar className="glu-text-accent h-4 w-4" aria-hidden="true" />
        <span>{label}</span>
      </label>
      <input
        id={id}
        type="date"
        min="1900-01-01"
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="glu-input min-h-[42px] px-3 py-2 text-sm font-medium"
      />
    </div>
  );
}
