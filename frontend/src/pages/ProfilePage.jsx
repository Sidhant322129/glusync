import { useState } from 'react';
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';
import { KeyRound, Link2, Loader2, LogOut, Mail, Palette, ShieldCheck, Unlink, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { ThemeSelector } from '../components/common/ThemeSelector.jsx';
import { PageTransition } from '../components/motion/MotionPrimitives.jsx';
import { useNotification } from '../context/NotificationContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { APP_DISCLAIMER } from '../utils/constants.js';
import { extractApiError } from '../utils/errors.js';

function LinkGoogleActionButton({ onLinkSuccess, onLinkError }) {
  const { linkGoogleAccount } = useAuth();
  const [linking, setLinking] = useState(false);

  const triggerLink = useGoogleLogin({
    flow: 'auth-code',
    onSuccess: async (codeResponse) => {
      if (linking || !codeResponse?.code) return;
      setLinking(true);
      try {
        await linkGoogleAccount({ code: codeResponse.code });
        onLinkSuccess();
      } catch (err) {
        onLinkError(extractApiError(err).message);
      } finally {
        setLinking(false);
      }
    },
    onError: () => onLinkError('Google account linking was cancelled or could not be completed.'),
    onNonOAuthError: () => onLinkError('Google popup was closed or blocked.'),
  });

  return (
    <button
      type="button"
      onClick={() => triggerLink()}
      disabled={linking}
      className="glu-btn-secondary inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
    >
      {linking ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <Link2 className="glu-text-accent h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{linking ? 'Linking...' : 'Link Google'}</span>
    </button>
  );
}

export function ProfilePage() {
  const { user, logout, unlinkGoogleAccount } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();

  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [accountActionError, setAccountActionError] = useState('');

  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const canUnlinkGoogle = Boolean(user?.googleLinked && user?.hasPassword);

  const handleLogout = () => {
    logout();
    notify({ type: 'info', message: 'You have been logged out.' });
    navigate('/login', { replace: true });
  };

  const handleConfirmUnlink = async () => {
    if (unlinking) return;
    setAccountActionError('');
    setUnlinking(true);
    try {
      await unlinkGoogleAccount();
      setConfirmUnlink(false);
      notify({ type: 'success', message: 'Google Sign-In unlinked from your account.' });
    } catch (err) {
      setAccountActionError(extractApiError(err).message);
      setConfirmUnlink(false);
    } finally {
      setUnlinking(false);
    }
  };

  const createdLabel = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '—';

  return (
    <PageTransition className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="glu-h1 glu-text-primary">Account Profile</h2>
        <p className="glu-text-muted mt-1 text-sm">
          Your authenticated GluSync account details, connected sign-in methods, and appearance
          preferences.
        </p>
      </div>

      <section className="glu-card overflow-hidden">
        <div
          className="flex items-center gap-4 border-b p-5 sm:p-6"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <span className="glu-badge-mint flex h-12 w-12 items-center justify-center rounded-2xl">
            <User className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="glu-text-primary truncate text-lg font-semibold">{user?.name}</p>
            <p className="glu-text-muted truncate text-sm">{user?.email}</p>
          </div>
        </div>

        <dl
          className="grid grid-cols-1 gap-4 border-b p-5 sm:grid-cols-2 sm:p-6"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div>
            <dt className="glu-text-muted flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Email</span>
            </dt>
            <dd className="glu-text-primary mt-1 truncate text-sm font-medium">{user?.email}</dd>
          </div>
          <div>
            <dt className="glu-text-muted text-xs font-semibold uppercase tracking-wider">
              Member Since
            </dt>
            <dd className="glu-text-primary mt-1 text-sm font-medium">{createdLabel}</dd>
          </div>
        </dl>

        {/* Connected Accounts */}
        <div
          className="space-y-4 border-b p-5 sm:p-6"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div>
            <h3 className="glu-card-title glu-text-primary">Connected Accounts</h3>
            <p className="glu-text-muted mt-0.5 text-xs">
              Manage how you sign in to GluSync. You must keep at least one active sign-in method.
            </p>
          </div>

          {accountActionError && (
            <div
              role="alert"
              className="glu-alert-error rounded-xl px-3.5 py-2.5 text-sm font-medium"
            >
              {accountActionError}
            </div>
          )}

          <div className="space-y-2.5">
            <div
              className="glu-surface-elevated flex items-center justify-between gap-3 rounded-xl border p-3.5"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="flex items-center gap-3">
                <KeyRound className="glu-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="glu-text-primary text-sm font-semibold">Email &amp; Password</p>
                  <p className="glu-text-muted text-xs">
                    {user?.hasPassword ? 'Configured on this account' : 'Not configured'}
                  </p>
                </div>
              </div>
              <span className="glu-badge-mint rounded-full px-2.5 py-0.5 text-xs font-semibold">
                {user?.hasPassword ? 'Active' : 'Not set'}
              </span>
            </div>

            <div
              className="glu-surface-elevated flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="flex items-center gap-3">
                <Link2 className="glu-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="glu-text-primary text-sm font-semibold">Google Sign-In</p>
                  <p className="glu-text-muted text-xs">
                    {user?.googleLinked
                      ? canUnlinkGoogle
                        ? 'Connected to your GluSync account'
                        : 'Connected (only active sign-in method)'
                      : 'Not connected'}
                  </p>
                </div>
              </div>

              {user?.googleLinked ? (
                canUnlinkGoogle ? (
                  <button
                    type="button"
                    onClick={() => setConfirmUnlink(true)}
                    className="glu-btn-secondary inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Unlink Google</span>
                  </button>
                ) : (
                  <span className="glu-text-muted text-xs font-medium">Required</span>
                )
              ) : googleClientId ? (
                <GoogleOAuthProvider clientId={googleClientId}>
                  <LinkGoogleActionButton
                    onLinkSuccess={() => {
                      setAccountActionError('');
                      notify({
                        type: 'success',
                        message: 'Google Sign-In linked to your account.',
                      });
                    }}
                    onLinkError={(msg) => setAccountActionError(msg)}
                  />
                </GoogleOAuthProvider>
              ) : (
                <span className="glu-text-muted text-xs font-medium">Unavailable</span>
              )}
            </div>
          </div>
        </div>

        <div
          className="flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <Palette className="glu-text-accent h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="glu-text-primary text-sm font-semibold">Appearance</p>
              <p className="glu-text-muted text-xs">Choose Light, Dark, or match your system.</p>
            </div>
          </div>
          <ThemeSelector />
        </div>

        <div className="glu-surface-elevated flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="glu-text-muted flex items-start gap-2.5 text-xs">
            <ShieldCheck className="glu-text-accent mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Your session token is stored in browser sessionStorage for this tab and cleared on
              logout.
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="glu-btn-secondary inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </section>

      <p className="glu-text-muted text-center text-xs">{APP_DISCLAIMER}</p>

      <ConfirmDialog
        isOpen={confirmUnlink}
        onClose={() => setConfirmUnlink(false)}
        onConfirm={handleConfirmUnlink}
        loading={unlinking}
        title="Unlink Google Sign-In"
        confirmLabel="Unlink Google"
        message="You will still be able to sign in using your email and password. Unlink Google Sign-In from this account?"
      />
    </PageTransition>
  );
}
