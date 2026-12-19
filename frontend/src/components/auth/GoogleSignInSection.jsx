import { useState } from 'react';
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';
import { Eye, EyeOff, Link2, Loader2 } from 'lucide-react';
import { motion as Motion, useReducedMotion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useNotification } from '../../context/NotificationContext.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { extractApiError } from '../../utils/errors.js';
import { Modal } from '../common/Modal.jsx';
import { MOTION_TOKENS } from '../motion/motionTokens.js';

function GoogleGLogo() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      aria-hidden="true"
      className="shrink-0"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fill="#4285F4"
        d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
      />
    </svg>
  );
}

function CustomGoogleButton({ destination, onErrorMessage, onLinkRequired }) {
  const { loginWithGoogle } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const [submitting, setSubmitting] = useState(false);

  const triggerGoogleLogin = useGoogleLogin({
    flow: 'auth-code',
    onSuccess: async (codeResponse) => {
      if (submitting) return;
      const code = codeResponse?.code;
      if (!code) {
        onErrorMessage?.('Google sign-in did not return a valid authorization code.');
        return;
      }

      onErrorMessage?.('');
      setSubmitting(true);
      try {
        await loginWithGoogle({ code });
        notify({ type: 'success', message: 'Signed in with Google.' });
        navigate(destination, { replace: true });
      } catch (err) {
        const resData = err?.response?.data;
        if (err?.response?.status === 409 && resData?.code === 'ACCOUNT_LINK_REQUIRED' && resData?.linkToken) {
          onLinkRequired({
            linkToken: resData.linkToken,
            email: resData.email || '',
          });
          return;
        }
        const parsed = extractApiError(err);
        onErrorMessage?.(parsed.message);
      } finally {
        setSubmitting(false);
      }
    },
    onError: () => {
      onErrorMessage?.('Google sign-in was cancelled or could not be completed.');
    },
    onNonOAuthError: () => {
      onErrorMessage?.('Google sign-in popup was closed or blocked.');
    },
  });

  return (
    <Motion.button
      type="button"
      onClick={() => triggerGoogleLogin()}
      disabled={submitting}
      whileHover={shouldReduceMotion || submitting ? undefined : { y: -1 }}
      whileTap={shouldReduceMotion || submitting ? undefined : { scale: 0.99 }}
      transition={{ duration: MOTION_TOKENS.microDuration, ease: 'easeOut' }}
      className="glu-btn-google inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-xs disabled:cursor-not-allowed disabled:opacity-60"
    >
      {submitting ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <GoogleGLogo />
      )}
      <span>{submitting ? 'Signing in with Google...' : 'Continue with Google'}</span>
    </Motion.button>
  );
}

export function GoogleSignInSection({
  destination = '/dashboard',
  onErrorMessage,
  clientIdOverride,
}) {
  const { linkGoogleWithPassword } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();

  const [pendingLink, setPendingLink] = useState(null);
  const [linkPassword, setLinkPassword] = useState('');
  const [showLinkPassword, setShowLinkPassword] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [linking, setLinking] = useState(false);

  const clientId = (
    clientIdOverride !== undefined
      ? clientIdOverride
      : import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
  ).trim();

  if (!clientId) {
    return null;
  }

  const closeLinkModal = () => {
    if (linking) return;
    setPendingLink(null);
    setLinkPassword('');
    setLinkError('');
    setShowLinkPassword(false);
  };

  const handleConfirmLink = async (event) => {
    event.preventDefault();
    if (!pendingLink?.linkToken || linking) return;
    if (!linkPassword) {
      setLinkError('Please enter your GluSync password.');
      return;
    }

    setLinkError('');
    setLinking(true);
    try {
      await linkGoogleWithPassword({
        linkToken: pendingLink.linkToken,
        password: linkPassword,
      });
      setPendingLink(null);
      setLinkPassword('');
      notify({ type: 'success', message: 'Google Sign-In linked to your account.' });
      navigate(destination, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err);
      setLinkError(parsed.message);
    } finally {
      setLinking(false);
    }
  };

  return (
    <div className="mt-5">
      <div className="relative flex items-center py-2">
        <div className="flex-grow border-t" style={{ borderColor: 'var(--color-border)' }} />
        <span className="glu-text-muted mx-3 shrink-0 text-xs font-medium uppercase tracking-wider">
          or
        </span>
        <div className="flex-grow border-t" style={{ borderColor: 'var(--color-border)' }} />
      </div>

      <div data-testid="google-signin-container" className="mt-2 w-full">
        <GoogleOAuthProvider clientId={clientId}>
          <CustomGoogleButton
            destination={destination}
            onErrorMessage={onErrorMessage}
            onLinkRequired={(info) => {
              setLinkError('');
              setLinkPassword('');
              setPendingLink(info);
            }}
          />
        </GoogleOAuthProvider>
      </div>

      <Modal
        isOpen={Boolean(pendingLink)}
        onClose={closeLinkModal}
        title="Link Google Sign-In"
        labelledBy="google-link-modal-title"
      >
        <p className="glu-text-muted text-sm leading-relaxed">
          An account for{' '}
          <span className="glu-text-primary font-semibold">{pendingLink?.email}</span> already
          exists. Enter your current GluSync password to link Google Sign-In without losing any
          readings or reports.
        </p>

        <form onSubmit={handleConfirmLink} noValidate className="mt-4 space-y-4">
          {linkError && (
            <div
              role="alert"
              className="glu-alert-error rounded-xl px-3.5 py-2.5 text-sm font-medium"
            >
              {linkError}
            </div>
          )}

          <div>
            <label
              htmlFor="link-account-password"
              className="glu-text-primary mb-1.5 block text-sm font-medium"
            >
              Current password
            </label>
            <div className="relative">
              <input
                id="link-account-password"
                type={showLinkPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={linkPassword}
                onChange={(e) => setLinkPassword(e.target.value)}
                className="glu-input min-h-[44px] w-full py-2 pl-3.5 pr-11 text-sm"
                placeholder="Enter your password"
              />
              <button
                type="button"
                onClick={() => setShowLinkPassword((prev) => !prev)}
                aria-label={showLinkPassword ? 'Hide password' : 'Show password'}
                className="glu-text-muted absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {showLinkPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeLinkModal}
              disabled={linking}
              className="glu-btn-secondary inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={linking}
              className="glu-btn-primary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60"
            >
              {linking ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Link2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{linking ? 'Linking...' : 'Link & Sign in'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
