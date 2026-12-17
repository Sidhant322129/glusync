import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '';

/**
 * Shared Axios HTTP client for GluSync API requests.
 * Uses Vite proxy (/api) in local development when VITE_API_URL is unset,
 * and targets VITE_API_URL directly when configured for deployment.
 */
export const apiClient = axios.create({
  baseURL,
  timeout: 8000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Fetches backend and database health status.
 * @returns {Promise<object>}
 */
export async function fetchHealthStatus() {
  const { data } = await apiClient.get('/api/health');
  return data;
}
