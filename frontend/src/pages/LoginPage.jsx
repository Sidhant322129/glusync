import { useState } from 'react';
import { Eye, EyeOff, LogIn, Sparkles } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { GoogleSignInSection } from '../components/auth/GoogleSignInSection.jsx';
import { isSafeInternalPath } from '../utils/navigation.js';
import { useNotification } from '../context/NotificationContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { AuthLayout } from '../layouts/AuthLayout.jsx';
import { DEMO_CREDENTIALS } from '../utils/constants.js';
import { extractApiError } from '../utils/errors.js';
import { validateLoginForm } from '../utils/validation.js';

export function LoginPage() {
  const { login } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const rawFrom = location.state?.from;
  const destination = isSafeInternalPath(rawFrom) ? rawFrom : '/dashboard';

  const submitCredentials = async (credentials) => {
    if (submitting) return;
    setApiError('');

    const validation = validateLoginForm(credentials);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await login(validation.normalized);
      notify({ type: 'success', message: 'Welcome back to GluSync.' });
      navigate(destination, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err);
      setApiError(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    submitCredentials({ email, password });
  };

  const handleDemoLogin = () => {
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    submitCredentials(DEMO_CREDENTIALS);
  };

  return (
    <AuthLayout
      title="Sign in to GluSync"
      subtitle="Enter your email and password to access your glucose log."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {apiError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
          >
            {apiError}
          </div>
        )}

        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-slate-800">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
            className="glu-input min-h-[44px] w-full px-3.5 py-2 text-sm"
            placeholder="you@example.com"
          />
          {errors.email && (
            <p id="login-email-error" className="mt-1 text-xs font-medium text-red-700">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-slate-800">
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              className="glu-input min-h-[44px] w-full py-2 pl-3.5 pr-11 text-sm"
              placeholder="Enter your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password && (
            <p id="login-password-error" className="mt-1 text-xs font-medium text-red-700">
              {errors.password}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
        </button>
      </form>

      <GoogleSignInSection destination={destination} onErrorMessage={setApiError} />

      <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-teal-900">Demonstration Account</p>
            <p className="text-xs text-teal-800">Fictional sample data ({DEMO_CREDENTIALS.email})</p>
          </div>
          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={submitting}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 ring-1 ring-teal-300 hover:bg-teal-100 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Demo Login</span>
          </button>
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-slate-600">
        New to GluSync?{' '}
        <Link to="/register" className="font-semibold text-teal-700 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
