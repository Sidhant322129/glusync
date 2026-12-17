import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './useAuth.js';
import {
  createReadingRequest,
  deleteReadingRequest,
  listReadingsRequest,
  updateReadingRequest,
} from '../services/readings.api.js';
import { extractApiError } from '../utils/errors.js';

export function useReadings({ date } = {}) {
  const { isAuthenticated, user } = useAuth();
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);
  const controllerRef = useRef(null);

  const fetchReadings = useCallback(async () => {
    if (!isAuthenticated) {
      setReadings([]);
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
      const data = await listReadingsRequest({ date, signal: controller.signal });
      if (reqId === requestIdRef.current) {
        setReadings(data.readings || []);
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
  }, [isAuthenticated, date]);

  useEffect(() => {
    if (!isAuthenticated) {
      setReadings([]);
      setError('');
      setLoading(false);
      return undefined;
    }

    fetchReadings();
    return () => {
      if (controllerRef.current) {
        controllerRef.current.abort();
      }
    };
  }, [isAuthenticated, user?.id, fetchReadings]);

  const addReading = useCallback(async (payload) => {
    const data = await createReadingRequest(payload);
    return data;
  }, []);

  const editReading = useCallback(async (id, payload) => {
    const data = await updateReadingRequest(id, payload);
    return data;
  }, []);

  const removeReading = useCallback(async (id) => {
    await deleteReadingRequest(id);
  }, []);

  return {
    readings,
    loading,
    error,
    refresh: fetchReadings,
    addReading,
    editReading,
    removeReading,
  };
}
