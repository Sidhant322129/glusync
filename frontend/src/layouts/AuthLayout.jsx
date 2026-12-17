import { useRef } from 'react';
import { BrandLogo } from '../components/common/BrandLogo.jsx';
import { useStaggerEntrance } from '../hooks/useAnimations.js';
import { APP_DISCLAIMER } from '../utils/constants.js';

export function AuthLayout({ title, subtitle, children }) {
  const rootRef = useRef(null);
  useStaggerEntrance(rootRef, '.auth-animate', []);

  return (
    <div ref={rootRef} className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-2">
      <aside className="glu-auth-brand-panel hidden flex-col justify-between p-12 lg:flex">
        <div className="auth-animate">
          <BrandLogo inverted />
        </div>
        <div className="auth-animate max-w-md space-y-4">
          <h1 className="text-3xl font-bold tracking-tight text-white">
            Track daily glucose readings with clarity.
          </h1>
          <p className="text-base leading-relaxed text-teal-50">
            Record morning, breakfast, lunch, and dinner readings in mg/dl and review
            daily, month-to-date, and previous-month summaries in one organized workspace.
          </p>
        </div>
        <p className="auth-animate text-xs text-teal-100/90">{APP_DISCLAIMER}</p>
      </aside>

      <main className="flex min-h-screen flex-col justify-center px-4 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="auth-animate mb-6 lg:hidden">
            <BrandLogo />
          </div>
          <div className="auth-animate glu-card p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
            </div>
            {children}
          </div>
          <p className="auth-animate mt-6 text-center text-xs text-slate-500 lg:hidden">
            {APP_DISCLAIMER}
          </p>
        </div>
      </main>
    </div>
  );
}
