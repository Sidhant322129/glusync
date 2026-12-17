import { LogOut, Mail, ShieldCheck, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotification } from '../context/NotificationContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { APP_DISCLAIMER } from '../utils/constants.js';

export function ProfilePage() {
  const { user, logout } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    notify({ type: 'info', message: 'You have been logged out.' });
    navigate('/login', { replace: true });
  };

  const createdLabel = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '—';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Account Profile</h2>
        <p className="mt-1 text-sm text-slate-600">
          Your authenticated GluSync account details.
        </p>
      </div>

      <section className="glu-card divide-y divide-slate-100">
        <div className="flex items-center gap-4 p-5 sm:p-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <User className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-semibold text-slate-900">{user?.name}</p>
            <p className="text-sm text-slate-600">{user?.email}</p>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <div>
            <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Email</span>
            </dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Member Since
            </dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">{createdLabel}</dd>
          </div>
        </dl>

        <div className="flex flex-col gap-3 bg-slate-50/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-2.5 text-xs text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <span>
              Your session token is stored in browser sessionStorage for this tab and cleared on
              logout.
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </section>

      <p className="text-xs text-slate-500">{APP_DISCLAIMER}</p>
    </div>
  );
}
