import { api } from './api.js';

export async function getDailyReportRequest({ date, signal } = {}) {
  const params = date ? { date } : undefined;
  const { data } = await api.get('/reports/daily', { params, signal });
  return data;
}

export async function getMonthToDateReportRequest({ date, signal } = {}) {
  const params = date ? { date } : undefined;
  const { data } = await api.get('/reports/month-to-date', { params, signal });
  return data;
}

export async function getPreviousMonthReportRequest({ date, signal } = {}) {
  const params = date ? { date } : undefined;
  const { data } = await api.get('/reports/previous-month', { params, signal });
  return data;
}
