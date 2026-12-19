import { useState } from 'react';
import { Eye, EyeOff, LogIn, Sparkles } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { GoogleSignInSection } from '../components/auth/GoogleSignInSection.jsx';
import { useNotification } from '../context/NotificationContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { AuthLayout } from '../layouts/AuthLayout.jsx';
import { DEMO_CREDENTIALS } from '../utils/constants.js';
import { extractApiError } from '../utils/errors.js';
import { isSafeInternalPath } from '../utils/navigation.js';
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
            className="glu-alert-error rounded-xl px-3.5 py-2.5 text-sm font-medium"
          >
            {apiError}
          </div>
        )}

        <div>
          <label htmlFor="login-email" className="glu-text-primary mb-1.5 block text-sm font-medium">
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
            <p id="login-email-error" className="mt-1 text-xs font-medium text-red-700 dark:text-red-300">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className="glu-text-primary mb-1.5 block text-sm font-medium">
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
              className="glu-text-muted absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password && (
            <p id="login-password-error" className="mt-1 text-xs font-medium text-red-700 dark:text-red-300">
              {errors.password}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="glu-btn-primary inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
        </button>
      </form>

      <GoogleSignInSection destination={destination} onErrorMessage={setApiError} />

      <div className="mt-4 flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={handleDemoLogin}
          disabled={submitting}
          className="glu-btn-secondary inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
        >
          <Sparkles className="glu-text-accent h-4 w-4" aria-hidden="true" />
          <span>Try Demo</span>
        </button>
        <p className="glu-text-muted text-xs">Explore with fictional sample data.</p>
      </div>

      <p className="glu-text-muted mt-6 text-center text-sm">
        New to GluSync?{' '}
        <Link to="/register" className="glu-text-accent font-semibold hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
