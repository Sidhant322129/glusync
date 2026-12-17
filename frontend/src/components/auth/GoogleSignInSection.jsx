import { useState } from 'react';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import { useNotification } from '../../context/NotificationContext.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { extractApiError } from '../../utils/errors.js';

export function GoogleSignInSection({
  destination = '/dashboard',
  onErrorMessage,
  clientIdOverride,
}) {
  const clientId = (
    clientIdOverride !== undefined
      ? clientIdOverride
      : import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
  ).trim();

  const { loginWithGoogle } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  if (!clientId) {
    return null;
  }

  const handleSuccess = async (credentialResponse) => {
    if (submitting) return;
    const credential = credentialResponse?.credential;
    if (!credential) {
      onErrorMessage?.('Google sign-in did not return a valid credential.');
      return;
    }

    onErrorMessage?.('');
    setSubmitting(true);
    try {
      await loginWithGoogle({ credential });
      notify({ type: 'success', message: 'Signed in with Google.' });
      navigate(destination, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err);
      onErrorMessage?.(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleError = () => {
    onErrorMessage?.('Google sign-in was cancelled or could not be completed.');
  };

  return (
    <div className="mt-5">
      <div className="relative flex items-center py-2">
        <div className="flex-grow border-t border-slate-200" />
        <span className="mx-3 shrink-0 text-xs font-medium uppercase tracking-wider text-slate-500">
          or
        </span>
        <div className="flex-grow border-t border-slate-200" />
      </div>

      <div className="mt-2 flex justify-center overflow-hidden">
        <GoogleOAuthProvider clientId={clientId}>
          <GoogleLogin
            onSuccess={handleSuccess}
            onError={handleError}
            text="continue_with"
            shape="rectangular"
            theme="outline"
            size="large"
            width="320"
          />
        </GoogleOAuthProvider>
      </div>
    </div>
  );
}
