export function formatAverage(avg) {
  if (avg === null || avg === undefined || Number.isNaN(Number(avg))) {
    return '—';
  }
  return Number(avg).toFixed(1);
}

export function formatStatValue(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) {
    return '—';
  }
  return String(val);
}
