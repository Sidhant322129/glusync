import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { GoogleSignInSection } from '../src/components/auth/GoogleSignInSection.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { NotificationProvider } from '../src/context/NotificationContext.jsx';
import * as authApi from '../src/services/auth.api.js';

vi.mock('../src/services/auth.api.js');

vi.mock('@react-oauth/google', () => ({
  GoogleOAuthProvider: ({ children }) => <div data-testid="google-provider">{children}</div>,
  GoogleLogin: ({ onSuccess, onError }) => (
    <div>
      <button
        type="button"
        onClick={() => onSuccess({ credential: 'mock-google-id-token' })}
      >
        Continue with Google
      </button>
      <button type="button" onClick={() => onError()}>
        Cancel Google
      </button>
    </div>
  ),
}));

function renderGoogleSection({ clientIdOverride = 'test-client-id', onErrorMessage = vi.fn() } = {}) {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <NotificationProvider>
        <AuthProvider>
          <Routes>
            <Route
              path="/login"
              element={
                <GoogleSignInSection
                  clientIdOverride={clientIdOverride}
                  onErrorMessage={onErrorMessage}
                />
              }
            />
            <Route path="/dashboard" element={<div>Dashboard Page</div>} />
          </Routes>
        </AuthProvider>
      </NotificationProvider>
    </MemoryRouter>
  );
}

describe('GluSync Frontend Google Sign-In', () => {
  it('hides Google sign-in when client ID is not configured', () => {
    renderGoogleSection({ clientIdOverride: '' });
    expect(screen.queryByRole('button', { name: /continue with google/i })).not.toBeInTheDocument();
  });

  it('authenticates via backend, stores GluSync JWT, and navigates to dashboard', async () => {
    const user = userEvent.setup();
    authApi.googleLoginRequest.mockResolvedValue({
      token: 'glusync-jwt-token',
      user: { id: 'g1', name: 'Google User', email: 'guser@example.com' },
    });

    renderGoogleSection();

    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
    });
    expect(sessionStorage.getItem('glusync_access_token')).toBe('glusync-jwt-token');
  });

  it('handles Google cancellation and backend 409 conflicts safely', async () => {
    const user = userEvent.setup();
    const onErrorMessage = vi.fn();

    renderGoogleSection({ onErrorMessage });

    await user.click(screen.getByRole('button', { name: /cancel google/i }));
    expect(onErrorMessage).toHaveBeenCalledWith(
      'Google sign-in was cancelled or could not be completed.'
    );

    authApi.googleLoginRequest.mockRejectedValue({
      response: {
        status: 409,
        data: {
          message:
            'An account with this email already exists. Please sign in using your email and password.',
        },
      },
    });

    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(onErrorMessage).toHaveBeenCalledWith(
        'An account with this email already exists. Please sign in using your email and password.'
      );
    });
  });
});
