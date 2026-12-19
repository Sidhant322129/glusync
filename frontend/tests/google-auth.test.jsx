import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleSignInSection } from '../src/components/auth/GoogleSignInSection.jsx';
import { ThemeSelector } from '../src/components/common/ThemeSelector.jsx';
import { ProfilePage } from '../src/pages/ProfilePage.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { NotificationProvider } from '../src/context/NotificationContext.jsx';
import { ThemeProvider } from '../src/context/ThemeContext.jsx';
import * as authApi from '../src/services/auth.api.js';

vi.mock('../src/services/auth.api.js');

let nextFlowResult = { type: 'success', code: 'mock-google-auth-code' };
let capturedGoogleFlow = null;

vi.mock('@react-oauth/google', () => ({
  GoogleOAuthProvider: ({ children }) => <div data-testid="google-provider">{children}</div>,
  useGoogleLogin: ({ flow, onSuccess, onError }) => {
    capturedGoogleFlow = flow;
    return () => {
      if (nextFlowResult.type === 'success') {
        onSuccess({ code: nextFlowResult.code });
      } else {
        onError();
      }
    };
  },
}));

function renderGoogleSection({ clientIdOverride = 'test-client-id', onErrorMessage = vi.fn() } = {}) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/login']}>
        <NotificationProvider>
          <AuthProvider>
            <ThemeSelector />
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
    </ThemeProvider>
  );
}

describe('GluSync Custom Google OAuth Button (auth-code flow)', () => {
  beforeEach(() => {
    nextFlowResult = { type: 'success', code: 'mock-google-auth-code' };
    capturedGoogleFlow = null;
  });

  it('hides Google sign-in when client ID is not configured', () => {
    renderGoogleSection({ clientIdOverride: '' });
    expect(screen.queryByRole('button', { name: /continue with google/i })).not.toBeInTheDocument();
  });

  it('renders a native full-width button with official Google G logo, auth-code flow, and no iframe', () => {
    renderGoogleSection();

    expect(capturedGoogleFlow).toBe('auth-code');
    const button = screen.getByRole('button', { name: /continue with google/i });
    expect(button).toBeInTheDocument();
    expect(button.className).toContain('glu-btn-google');
    expect(button.className).toContain('w-full');
    expect(button.className).toContain('min-h-[44px]');
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('exchanges authorization code via backend, stores GluSync JWT, and navigates to dashboard', async () => {
    const user = userEvent.setup();
    authApi.googleLoginRequest.mockResolvedValue({
      token: 'glusync-jwt-token',
      user: { id: 'g1', name: 'Google User', email: 'guser@example.com' },
    });

    renderGoogleSection();

    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(authApi.googleLoginRequest).toHaveBeenCalledWith({ code: 'mock-google-auth-code' });
      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
    });
    expect(sessionStorage.getItem('glusync_access_token')).toBe('glusync-jwt-token');
  });

  it('handles Google cancellation and backend 409 conflicts safely', async () => {
    const user = userEvent.setup();
    const onErrorMessage = vi.fn();

    renderGoogleSection({ onErrorMessage });

    nextFlowResult = { type: 'error' };
    await user.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(onErrorMessage).toHaveBeenCalledWith(
      'Google sign-in was cancelled or could not be completed.'
    );

    nextFlowResult = { type: 'success', code: 'mock-google-auth-code' };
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

  it('applies Light and Dark theme classes consistently without re-rendering an iframe', async () => {
    const user = userEvent.setup();
    renderGoogleSection();

    const button = screen.getByRole('button', { name: /continue with google/i });
    expect(button.className).toContain('glu-btn-google');

    await user.click(screen.getByRole('radio', { name: /dark theme/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: /continue with google/i })).toBe(button);

    await user.click(screen.getByRole('radio', { name: /light theme/i }));
    expect(document.documentElement.classList.contains('light')).toBe(true);
  });

  it('prompts for password confirmation on ACCOUNT_LINK_REQUIRED and links account without replacing password', async () => {
    const user = userEvent.setup();
    authApi.googleLoginRequest.mockRejectedValue({
      response: {
        status: 409,
        data: {
          code: 'ACCOUNT_LINK_REQUIRED',
          linkToken: 'signed-link-token',
          email: 'existing@example.com',
          message: 'An account with this email already exists.',
        },
      },
    });
    authApi.linkGoogleWithPasswordRequest.mockResolvedValue({
      token: 'linked-jwt-token',
      user: {
        id: 'u-existing',
        name: 'Existing User',
        email: 'existing@example.com',
        hasPassword: true,
        googleLinked: true,
      },
    });

    renderGoogleSection();

    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    expect(await screen.findByRole('dialog', { name: /link google sign-in/i })).toBeInTheDocument();
    const passwordInput = screen.getByLabelText(/current password/i);
    fireEvent.change(passwordInput, { target: { value: 'ValidPass#2026' } });
    await user.click(screen.getByRole('button', { name: /link & sign in/i }));

    await waitFor(() => {
      expect(authApi.linkGoogleWithPasswordRequest).toHaveBeenCalledWith({
        linkToken: 'signed-link-token',
        password: 'ValidPass#2026',
      });
      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
    });
    expect(sessionStorage.getItem('glusync_access_token')).toBe('linked-jwt-token');
  });

  it('renders Connected Accounts on ProfilePage and prevents unlinking the only sign-in method', async () => {
    sessionStorage.setItem('glusync_access_token', 'mock-jwt');
    authApi.getProfileRequest.mockResolvedValue({
      user: {
        id: 'g-only',
        name: 'Google Only',
        email: 'gonly@example.com',
        hasPassword: false,
        googleLinked: true,
        createdAt: '2026-12-19T00:00:00.000Z',
      },
    });

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/profile']}>
          <NotificationProvider>
            <AuthProvider>
              <ProfilePage />
            </AuthProvider>
          </NotificationProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(await screen.findByText(/connected accounts/i)).toBeInTheDocument();
    expect(screen.getByText(/connected \(only active sign-in method\)/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /unlink google/i })).not.toBeInTheDocument();
  });
});
