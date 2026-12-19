import { useState } from 'react';
import { Eye, EyeOff, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleSignInSection } from '../components/auth/GoogleSignInSection.jsx';
import { useNotification } from '../context/NotificationContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { AuthLayout } from '../layouts/AuthLayout.jsx';
import { extractApiError } from '../utils/errors.js';
import { validateRegisterForm } from '../utils/validation.js';

export function RegisterPage() {
  const { register } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setApiError('');

    const validation = validateRegisterForm({ name, email, password, confirmPassword });
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await register(validation.normalized);
      notify({
        type: 'success',
        message: 'Account created successfully. Please log in.',
      });
      navigate('/login', { replace: true });
    } catch (err) {
      const parsed = extractApiError(err);
      setApiError(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Register to start recording and reviewing your glucose readings."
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
          <label htmlFor="reg-name" className="glu-text-primary mb-1.5 block text-sm font-medium">
            Full name
          </label>
          <input
            id="reg-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'reg-name-error' : undefined}
            className="glu-input min-h-[44px] w-full px-3.5 py-2 text-sm"
            placeholder="Jane Doe"
          />
          {errors.name && (
            <p id="reg-name-error" className="mt-1 text-xs font-medium text-red-700 dark:text-red-300">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="reg-email" className="glu-text-primary mb-1.5 block text-sm font-medium">
            Email address
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'reg-email-error' : undefined}
            className="glu-input min-h-[44px] w-full px-3.5 py-2 text-sm"
            placeholder="jane@example.com"
          />
          {errors.email && (
            <p id="reg-email-error" className="mt-1 text-xs font-medium text-red-700 dark:text-red-300">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="reg-password" className="glu-text-primary mb-1.5 block text-sm font-medium">
            Password
          </label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'reg-password-error' : 'reg-password-hint'}
              className="glu-input min-h-[44px] w-full py-2 pl-3.5 pr-11 text-sm"
              placeholder="At least 8 characters"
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
          <p id="reg-password-hint" className="glu-text-muted mt-1 text-xs">
            Minimum 8 characters, up to 72 UTF-8 bytes.
          </p>
          {errors.password && (
            <p id="reg-password-error" className="mt-1 text-xs font-medium text-red-700 dark:text-red-300">
              {errors.password}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="reg-confirm-password" className="glu-text-primary mb-1.5 block text-sm font-medium">
            Confirm password
          </label>
          <input
            id="reg-confirm-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={errors.confirmPassword ? 'reg-confirm-error' : undefined}
            className="glu-input min-h-[44px] w-full px-3.5 py-2 text-sm"
            placeholder="Re-enter your password"
          />
          {errors.confirmPassword && (
            <p id="reg-confirm-error" className="mt-1 text-xs font-medium text-red-700 dark:text-red-300">
              {errors.confirmPassword}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="glu-btn-primary inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm disabled:opacity-60"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? 'Creating account...' : 'Create account'}</span>
        </button>
      </form>

      <GoogleSignInSection destination="/dashboard" onErrorMessage={setApiError} />

      <p className="glu-text-muted mt-6 text-center text-sm">
        Already have an account?{' '}
        <Link to="/login" className="glu-text-accent font-semibold hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
