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

export async function googleLoginRequest({ code, credential }, options = {}) {
  const payload = code ? { code } : { credential };
  const { data } = await api.post('/auth/google', payload, {
    signal: options.signal,
  });
  return data;
}

export async function linkGoogleWithPasswordRequest({ linkToken, password }, options = {}) {
  const { data } = await api.post(
    '/auth/google/link-password',
    { linkToken, password },
    { signal: options.signal }
  );
  return data;
}

export async function linkGoogleAccountRequest({ code, credential }, options = {}) {
  const payload = code ? { code } : { credential };
  const { data } = await api.post('/auth/google/link', payload, {
    signal: options.signal,
  });
  return data;
}

export async function unlinkGoogleAccountRequest(options = {}) {
  const { data } = await api.delete('/auth/google/link', {
    signal: options.signal,
  });
  return data;
}

export async function getProfileRequest(options = {}) {
  const { data } = await api.get('/auth/me', {
    signal: options.signal,
  });
  return data;
}
