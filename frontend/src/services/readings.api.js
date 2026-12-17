import { api } from './api.js';

export async function listReadingsRequest({ date, signal } = {}) {
  const params = date ? { date } : undefined;
  const { data } = await api.get('/readings', { params, signal });
  return data;
}

export async function getReadingRequest(id, { signal } = {}) {
  const { data } = await api.get(`/readings/${id}`, { signal });
  return data;
}

export async function createReadingRequest(payload, { signal } = {}) {
  const { data } = await api.post('/readings', payload, { signal });
  return data;
}

export async function updateReadingRequest(id, payload, { signal } = {}) {
  const { data } = await api.patch(`/readings/${id}`, payload, { signal });
  return data;
}

export async function deleteReadingRequest(id, { signal } = {}) {
  await api.delete(`/readings/${id}`, { signal });
}
