import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

let pool = null;

/**
 * Builds the TLS configuration for PostgreSQL with strict certificate verification.
 * @returns {false | { rejectUnauthorized: true, ca?: string }}
 */
function buildSslConfig() {
  const isLocal =
    env.databaseUrl.includes('localhost') || env.databaseUrl.includes('127.0.0.1');

  if (isLocal) {
    return false;
  }

  const sslConfig = { rejectUnauthorized: true };

  if (env.databaseSslCaPath) {
    const resolvedPath = path.resolve(env.databaseSslCaPath);
    sslConfig.ca = fs.readFileSync(resolvedPath, 'utf8');
  }

  return sslConfig;
}

/**
 * Returns a shared, bounded PostgreSQL connection pool if DATABASE_URL is configured.
 * Enforces TLS certificate verification for non-local databases.
 * @returns {pg.Pool | null}
 */
export function getPool() {
  if (!env.databaseUrl) {
    return null;
  }

  if (!pool) {
    pool = new Pool({
      connectionString: env.databaseUrl,
      ssl: buildSslConfig(),
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      query_timeout: 5000,
      statement_timeout: 5000,
    });
  }

  return pool;
}

/**
 * Verifies connectivity to Supabase PostgreSQL using SELECT 1.
 * Returns sanitized status messages without exposing credentials or internal details.
 * @returns {Promise<{ configured: boolean, connected: boolean, message: string }>}
 */
export async function checkDatabaseHealth() {
  const activePool = getPool();
  if (!activePool) {
    return {
      configured: false,
      connected: false,
      message: 'Database is not configured',
    };
  }

  try {
    await activePool.query('SELECT 1');
    return {
      configured: true,
      connected: true,
      message: 'Connected to PostgreSQL',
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
 * Closes the PostgreSQL pool during graceful shutdown.
 */
export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
