import { api } from './api.js';

export async function registerRequest({ name, email, password }, options = {}) {
  const { data } = await api.post(
    '/auth/register',
    { name, email, password },
    { signal: options.signal }
  );
  return data;
}

export async function loginRequest({ email, password }, options = {}) {
  const { data } = await api.post(
    '/auth/login',
    { email, password },
    { signal: options.signal }
  );
  return data;
}

export async function googleLoginRequest({ credential }, options = {}) {
  const { data } = await api.post(
    '/auth/google',
    { credential },
    { signal: options.signal }
  );
  return data;
}

export async function getProfileRequest(options = {}) {
  const { data } = await api.get('/auth/me', {
    signal: options.signal,
  });
  return data;
}
