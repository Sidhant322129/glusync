import { Activity } from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../../utils/constants.js';

export function BrandLogo({ inverted = false, compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
          inverted
            ? 'bg-white/15 text-white ring-1 ring-white/25'
            : 'bg-teal-700 text-white shadow-sm'
        }`}
      >
        <Activity className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <span
          className={`block font-bold tracking-tight ${
            compact ? 'text-base' : 'text-lg'
          } ${inverted ? 'text-white' : 'text-slate-900'}`}
        >
          {APP_NAME}
        </span>
        {!compact && (
          <span
            className={`block truncate text-xs ${
              inverted ? 'text-teal-100' : 'text-slate-500'
            }`}
          >
            {APP_TAGLINE}
          </span>
        )}
      </div>
    </div>
  );
}
