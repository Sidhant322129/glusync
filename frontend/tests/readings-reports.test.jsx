import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../src/components/common/Modal.jsx';
import { ReadingModal } from '../src/components/readings/ReadingForm.jsx';
import { AuthContext } from '../src/context/AuthContext.jsx';
import { NotificationProvider } from '../src/context/NotificationContext.jsx';
import { ReportsPage } from '../src/pages/ReportsPage.jsx';
import * as reportsApi from '../src/services/reports.api.js';
import { getTodayIst } from '../src/utils/date.js';

vi.mock('../src/services/reports.api.js');

function renderWithProviders(ui) {
  const authValue = {
    user: { id: 'u1', name: 'Test User', email: 'test@example.com' },
    token: 'test-token',
    isAuthenticated: true,
    isInitializing: false,
    sessionNetworkError: '',
    retrySessionVerification: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  };

  return render(
    <MemoryRouter>
      <NotificationProvider>
        <AuthContext.Provider value={authValue}>{ui}</AuthContext.Provider>
      </NotificationProvider>
    </MemoryRouter>
  );
}

describe('GluSync ReadingForm, ConfirmDialog & ReportsPage', () => {
  it('submits clean create payload without user_id, sends only changed fields on edit, and shows 409 errors', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue({});
    const todayIst = getTodayIst();

    const { rerender } = render(
      <ReadingModal
        isOpen
        onClose={vi.fn()}
        mode="create"
        defaultDate={todayIst}
        defaultSlot="morning_fasting"
        onSubmit={onSubmit}
      />
    );

    await user.type(screen.getByLabelText(/glucose value/i), '125');
    await user.click(screen.getByRole('button', { name: /save reading/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        { reading_date: todayIst, time_slot: 'morning_fasting', glucose_value: 125 },
        undefined
      );
    });
    expect(onSubmit.mock.calls[0][0].user_id).toBeUndefined();

    // Edit mode sends only changed fields and surfaces HTTP 409 error
    const onEditSubmit = vi.fn().mockRejectedValue({
      response: {
        status: 409,
        data: { message: 'You already have an After lunch reading for this date.' },
      },
    });

    rerender(
      <ReadingModal
        isOpen
        onClose={vi.fn()}
        mode="edit"
        initialReading={{
          id: 'r-1',
          reading_date: todayIst,
          time_slot: 'morning_fasting',
          glucose_value: 110,
        }}
        onSubmit={onEditSubmit}
      />
    );

    await user.selectOptions(screen.getByLabelText(/time slot/i), 'after_lunch');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(onEditSubmit).toHaveBeenCalledWith({ time_slot: 'after_lunch' }, 'r-1');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You already have an After lunch reading for this date.'
    );
  });

  it('supports cancelling and confirming delete dialog', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        isOpen
        onClose={onClose}
        onConfirm={onConfirm}
        message="Delete your After lunch reading for 17 December 2026?"
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /delete/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders daily, month-to-date, and empty previous-month reports with 1-decimal averages', async () => {
    const user = userEvent.setup();

    reportsApi.getDailyReportRequest.mockResolvedValue({
      success: true,
      reportType: 'daily',
      selectedDate: '2026-12-17',
      period: { startDate: '2026-12-17', endDate: '2026-12-17' },
      summary: { highest: 150, lowest: 100, average: 125, count: 2 },
      readings: [
        { id: '1', reading_date: '2026-12-17', time_slot: 'morning_fasting', glucose_value: 100 },
        { id: '2', reading_date: '2026-12-17', time_slot: 'after_lunch', glucose_value: 150 },
      ],
    });
    reportsApi.getPreviousMonthReportRequest.mockResolvedValue({
      success: true,
      reportType: 'previous-month',
      selectedDate: '2026-12-17',
      period: { startDate: '2026-11-01', endDate: '2026-11-30' },
      summary: { highest: null, lowest: null, average: null, count: 0 },
      message: 'No readings available for this period.',
    });

    renderWithProviders(<ReportsPage />);

    expect(await screen.findByText('125.0')).toBeInTheDocument();
    expect(screen.getByText('2/4')).toBeInTheDocument();
    expect(screen.getAllByText('Not recorded')).toHaveLength(2);

    reportsApi.getMonthToDateReportRequest.mockResolvedValue({
      success: true,
      reportType: 'month-to-date',
      selectedDate: '2026-12-17',
      period: { startDate: '2026-12-01', endDate: '2026-12-17' },
      summary: { highest: 160, lowest: 100, average: 130, count: 4 },
    });
    await user.click(screen.getByRole('tab', { name: /month-to-date/i }));
    expect(await screen.findByText('130.0')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /previous month/i }));
    expect(
      await screen.findByText(/entire previous calendar month relative to the selected date/i)
    ).toBeInTheDocument();
    expect(screen.getByText('No readings available for this period.')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });
});
