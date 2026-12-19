import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ThemeSelector } from '../src/components/common/ThemeSelector.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { NotificationProvider } from '../src/context/NotificationContext.jsx';
import { THEME_STORAGE_KEY, ThemeProvider } from '../src/context/ThemeContext.jsx';
import { useAuth } from '../src/hooks/useAuth.js';
import { useTheme } from '../src/hooks/useTheme.js';

function createMatchMediaMock(initialDark = false) {
  let matches = initialDark;
  const listeners = new Set();

  const mock = vi.fn().mockImplementation((query) => ({
    get matches() {
      return query.includes('prefers-color-scheme: dark') ? matches : false;
    },
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: (_event, cb) => listeners.add(cb),
    removeEventListener: (_event, cb) => listeners.delete(cb),
    dispatchEvent: vi.fn(),
  }));

  return {
    mock,
    setDark(nextDark) {
      matches = nextDark;
      listeners.forEach((cb) => cb({ matches: nextDark }));
    },
  };
}

function ThemeProbe() {
  const { theme, resolvedTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-pref">{theme}</span>
      <span data-testid="theme-resolved">{resolvedTheme}</span>
      <ThemeSelector />
    </div>
  );
}

function LogoutProbe() {
  const { logout } = useAuth();
  return (
    <button type="button" onClick={() => logout()}>
      Trigger Logout
    </button>
  );
}

describe('GluSync Light, Dark, and System Theme', () => {
  it('defaults to system preference, supports invalid fallback, and responds to OS changes', () => {
    const mm = createMatchMediaMock(false);
    window.matchMedia = mm.mock;

    // Invalid stored preference falls back to 'system'
    localStorage.setItem(THEME_STORAGE_KEY, 'neon-purple');

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-pref')).toHaveTextContent('system');
    expect(screen.getByTestId('theme-resolved')).toHaveTextContent('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);

    // OS switches to dark while System is selected
    act(() => {
      mm.setDark(true);
    });
    expect(screen.getByTestId('theme-resolved')).toHaveTextContent('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('switches between Light, Dark, and System, persists across refresh, and survives logout', async () => {
    const user = userEvent.setup();
    const mm = createMatchMediaMock(false);
    window.matchMedia = mm.mock;

    const { unmount } = render(
      <ThemeProvider>
        <NotificationProvider>
          <AuthProvider>
            <ThemeProbe />
            <LogoutProbe />
          </AuthProvider>
        </NotificationProvider>
      </ThemeProvider>
    );

    await user.click(screen.getByRole('radio', { name: /dark theme/i }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('radio', { name: /dark theme/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    // Logout preserves glusync_theme
    await user.click(screen.getByRole('button', { name: /trigger logout/i }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    // Simulate page refresh (unmount & remount ThemeProvider)
    unmount();
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-pref')).toHaveTextContent('dark');
    expect(screen.getByTestId('theme-resolved')).toHaveTextContent('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await user.click(screen.getByRole('radio', { name: /light theme/i }));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
  });
});
