import axios from 'axios';
import { API_TIMEOUT_MS } from '../utils/constants.js';

export function resolveApiBaseUrl(rawUrl = import.meta.env.VITE_API_URL) {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '/api';
  }
  if (trimmed === '/api' || trimmed.endsWith('/api')) {
    return trimmed;
  }
  return `${trimmed}/api`;
}

export const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: API_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

let getTokenFn = () => null;
let onUnauthorizedFn = () => {};
let sessionGeneration = 0;

export function bumpSessionGeneration() {
  sessionGeneration += 1;
  return sessionGeneration;
}

export function configureApiAuth({ getToken, onUnauthorized }) {
  getTokenFn = getToken;
  onUnauthorizedFn = onUnauthorized;
}

let requestInterceptorId = null;
let responseInterceptorId = null;

export function registerApiInterceptors() {
  if (requestInterceptorId !== null) {
    api.interceptors.request.eject(requestInterceptorId);
  }
  if (responseInterceptorId !== null) {
    api.interceptors.response.eject(responseInterceptorId);
  }

  requestInterceptorId = api.interceptors.request.use((config) => {
    const token = getTokenFn();
    config._sessionGeneration = sessionGeneration;
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  responseInterceptorId = api.interceptors.response.use(
    (response) => response,
    (error) => {
      const status = error?.response?.status;
      const url = error?.config?.url || '';
      const isAuthCredentialEndpoint =
        url.includes('/auth/login') || url.includes('/auth/register');

      if (
        status === 401 &&
        !isAuthCredentialEndpoint &&
        error?.config?._sessionGeneration === sessionGeneration
      ) {
        onUnauthorizedFn();
      }
      return Promise.reject(error);
    }
  );
}

registerApiInterceptors();
