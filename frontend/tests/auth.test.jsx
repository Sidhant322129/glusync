import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';
import * as authApi from '../src/services/auth.api.js';
import * as readingsApi from '../src/services/readings.api.js';
import * as reportsApi from '../src/services/reports.api.js';

vi.mock('../src/services/auth.api.js');
vi.mock('../src/services/readings.api.js');
vi.mock('../src/services/reports.api.js');

describe('GluSync Authentication & Routing Integration', () => {
  it('redirects unauthenticated users from protected route to /login', async () => {
    window.history.pushState({}, '', '/dashboard');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /sign in to glusync/i })).toBeInTheDocument();
  });

  it('logs in successfully, displays dashboard, and clears state on logout', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/login');

    authApi.loginRequest.mockResolvedValue({
      token: 'mock-jwt-token',
      user: { id: 'u1', name: 'Alice Demo', email: 'alice@example.com' },
    });
    reportsApi.getDailyReportRequest.mockResolvedValue({
      success: true,
      reportType: 'daily',
      selectedDate: '2026-12-17',
      period: { startDate: '2026-12-17', endDate: '2026-12-17' },
      summary: { highest: 140, lowest: 95, average: 117.5, count: 2 },
      readings: [],
    });
    reportsApi.getMonthToDateReportRequest.mockResolvedValue({
      success: true,
      reportType: 'month-to-date',
      selectedDate: '2026-12-17',
      period: { startDate: '2026-12-01', endDate: '2026-12-17' },
      summary: { highest: 140, lowest: 95, average: 117.5, count: 2 },
    });
    reportsApi.getPreviousMonthReportRequest.mockResolvedValue({
      success: true,
      reportType: 'previous-month',
      selectedDate: '2026-12-17',
      period: { startDate: '2026-11-01', endDate: '2026-11-30' },
      summary: { highest: null, lowest: null, average: null, count: 0 },
    });
    readingsApi.listReadingsRequest.mockResolvedValue({ success: true, readings: [] });

    render(<App />);

    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'ValidPass#2026');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/welcome back, alice demo/i)).toBeInTheDocument();
    expect(sessionStorage.getItem('glusync_access_token')).toBe('mock-jwt-token');

    await user.click(screen.getAllByRole('button', { name: /log out/i })[0]);
    expect(await screen.findByRole('heading', { name: /sign in to glusync/i })).toBeInTheDocument();
    expect(sessionStorage.getItem('glusync_access_token')).toBeNull();
  });

  it('displays invalid login error and redirects after registration', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/login');

    authApi.loginRequest.mockRejectedValue({
      response: { status: 401, data: { message: 'Invalid email or password.' } },
    });

    render(<App />);

    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPass#1');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');

    // Navigate to register and create account
    await user.click(screen.getByRole('link', { name: /create an account/i }));
    authApi.registerRequest.mockResolvedValue({
      user: { id: 'u2', name: 'Bob', email: 'bob@example.com' },
    });

    await user.type(screen.getByLabelText(/full name/i), 'Bob');
    await user.type(screen.getByLabelText(/email address/i), 'bob@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass#2026');
    await user.type(screen.getByLabelText(/confirm password/i), 'StrongPass#2026');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to glusync/i })).toBeInTheDocument();
    });
  });
});
