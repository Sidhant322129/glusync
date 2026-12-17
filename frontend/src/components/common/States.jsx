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
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-slate-600"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-8 w-8 animate-spin text-teal-700" aria-hidden="true" />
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
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
        {createElement(icon, { className: 'h-6 w-6', 'aria-hidden': true })}
      </span>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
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
      className="glu-card flex flex-col items-center justify-center border-red-200 bg-red-50/50 px-6 py-8 text-center"
    >
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-red-100 text-red-700">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-red-700">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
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
      <label htmlFor={id} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
        <Calendar className="h-4 w-4 text-teal-700" aria-hidden="true" />
        <span>{label}</span>
      </label>
      <input
        id={id}
        type="date"
        min="1900-01-01"
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="glu-input min-h-[42px] px-3 py-2 text-sm font-medium text-slate-900"
      />
    </div>
  );
}
