import { Router } from 'express';
import { checkDatabaseHealth } from '../config/db.js';

/**
 * Normalizes and sanitizes database health responses so internal errors never leak.
 * @param {() => Promise<{ configured: boolean, connected: boolean, message?: string }>} dbHealthCheck
 * @returns {Promise<{ configured: boolean, connected: boolean, message: string }>}
 */
async function getSanitizedDbHealth(dbHealthCheck) {
  try {
    const result = await dbHealthCheck();
    return {
      configured: Boolean(result?.configured),
      connected: Boolean(result?.connected),
      message: result?.connected
        ? 'Connected to PostgreSQL'
        : result?.configured === false
          ? 'Database is not configured'
          : 'Database connection unavailable',
    };
  } catch {
    return {
      configured: true,
      connected: false,
      message: 'Database connection unavailable',
    };
  }
}

/**
 * Creates liveness (/health), readiness (/health/ready), and legacy (/api/health) handlers.
 * @param {object} [options]
 * @param {() => Promise<{ configured: boolean, connected: boolean, message?: string }>} [options.dbHealthCheck]
 * @returns {{ livenessRouter: Router, apiHealthRouter: Router }}
 */
export function createHealthRouters({ dbHealthCheck = checkDatabaseHealth } = {}) {
  const livenessRouter = Router();
  const apiHealthRouter = Router();

  // Independent liveness probe — does not touch the database
  livenessRouter.get('/', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'glusync-api',
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness probe — returns 503 when database is unavailable
  livenessRouter.get('/ready', async (_req, res) => {
    const database = await getSanitizedDbHealth(dbHealthCheck);
    const statusCode = database.connected ? 200 : 503;

    res.status(statusCode).json({
      status: database.connected ? 'ready' : 'unavailable',
      service: 'glusync-api',
      timestamp: new Date().toISOString(),
      database,
    });
  });

  // Preserved frontend compatibility endpoint
  apiHealthRouter.get('/', async (_req, res) => {
    const database = await getSanitizedDbHealth(dbHealthCheck);

    res.status(200).json({
      status: 'ok',
      service: 'glusync-api',
      tagline: 'Stay in sync with your health.',
      timestamp: new Date().toISOString(),
      database,
    });
  });

  return { livenessRouter, apiHealthRouter };
}
