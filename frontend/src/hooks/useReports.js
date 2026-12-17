import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './useAuth.js';
import {
  getDailyReportRequest,
  getMonthToDateReportRequest,
  getPreviousMonthReportRequest,
} from '../services/reports.api.js';
import { extractApiError } from '../utils/errors.js';

export function useReports({ date, mode = 'all' } = {}) {
  const { isAuthenticated, user } = useAuth();
  const [dailyReport, setDailyReport] = useState(null);
  const [mtdReport, setMtdReport] = useState(null);
  const [prevMonthReport, setPrevMonthReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);
  const controllerRef = useRef(null);

  const fetchReports = useCallback(async () => {
    if (!isAuthenticated) {
      setDailyReport(null);
      setMtdReport(null);
      setPrevMonthReport(null);
      setLoading(false);
      setError('');
      return;
    }

    if (controllerRef.current) {
      controllerRef.current.abort();
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    const reqId = ++requestIdRef.current;

    setLoading(true);
    setError('');
    try {
      const signal = controller.signal;
      if (mode === 'daily') {
        const daily = await getDailyReportRequest({ date, signal });
        if (reqId === requestIdRef.current) setDailyReport(daily);
      } else if (mode === 'month-to-date') {
        const mtd = await getMonthToDateReportRequest({ date, signal });
        if (reqId === requestIdRef.current) setMtdReport(mtd);
      } else if (mode === 'previous-month') {
        const prev = await getPreviousMonthReportRequest({ date, signal });
        if (reqId === requestIdRef.current) setPrevMonthReport(prev);
      } else {
        const [daily, mtd, prev] = await Promise.all([
          getDailyReportRequest({ date, signal }),
          getMonthToDateReportRequest({ date, signal }),
          getPreviousMonthReportRequest({ date, signal }),
        ]);
        if (reqId === requestIdRef.current) {
          setDailyReport(daily);
          setMtdReport(mtd);
          setPrevMonthReport(prev);
        }
      }
    } catch (err) {
      const parsed = extractApiError(err);
      if (!parsed.isCanceled && reqId === requestIdRef.current) {
        setError(parsed.message);
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [isAuthenticated, date, mode]);

  useEffect(() => {
    if (!isAuthenticated) {
      setDailyReport(null);
      setMtdReport(null);
      setPrevMonthReport(null);
      setError('');
      setLoading(false);
      return undefined;
    }

    fetchReports();
    return () => {
      if (controllerRef.current) {
        controllerRef.current.abort();
      }
    };
  }, [isAuthenticated, user?.id, fetchReports]);

  return {
    dailyReport,
    mtdReport,
    prevMonthReport,
    loading,
    error,
    refresh: fetchReports,
  };
}
