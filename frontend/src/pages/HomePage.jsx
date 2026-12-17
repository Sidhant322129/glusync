import { useCallback, useEffect, useState } from 'react';
import { fetchHealthStatus } from '../api/client.js';

export function HomePage() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchHealthStatus();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err.message || 'Unable to reach GluSync API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  return (
    <main className="page-container">
      <section className="hero-card">
        <span className="badge">Phase 1 · Project Setup</span>
        <h1>GluSync</h1>
        <p className="tagline">Stay in sync with your health.</p>
        <p className="subtitle">
          Blood Glucose Tracker — Full-stack foundation powered by React, Vite,
          Express.js, and Supabase PostgreSQL.
        </p>

        <div className="status-panel">
          <div className="status-header">
            <h2>System Verification</h2>
            <button
              type="button"
              className="retry-button"
              onClick={loadHealth}
              disabled={loading}
            >
              {loading ? 'Checking...' : 'Retry Check'}
            </button>
          </div>
          {loading && <p className="status-text">Checking backend health...</p>}
          {!loading && error && (
            <p className="status-error">
              API Offline: {error}. Start the backend server on port 5000.
            </p>
          )}
          {!loading && health && (
            <ul className="status-list">
              <li>
                <strong>API Status:</strong> {health.status} ({health.service})
              </li>
              <li>
                <strong>Database:</strong>{' '}
                {health.database?.connected
                  ? 'Connected'
                  : health.database?.message || 'Not configured'}
              </li>
              <li>
                <strong>Checked At:</strong>{' '}
                {new Date(health.timestamp).toLocaleString()}
              </li>
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}
