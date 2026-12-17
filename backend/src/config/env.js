import dotenv from 'dotenv';

dotenv.config();

/**
 * Parses and validates environment variables for the GluSync backend.
 * Never logs or exposes secret values in error messages.
 * @param {object} [options]
 * @param {boolean} [options.requireDatabaseUrl]
 * @returns {{ port: number, nodeEnv: string, corsOrigin: string, databaseUrl: string }}
 */
export function loadEnv({ requireDatabaseUrl = process.env.NODE_ENV !== 'test' } = {}) {
  const rawPort = process.env.PORT || '5000';
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid PORT environment variable: must be an integer between 1 and 65535.');
  }

  const nodeEnv = process.env.NODE_ENV || 'development';
  const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
  const appTimezone = (process.env.APP_TIMEZONE || 'Asia/Kolkata').trim();
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const databaseSslCaPath = (process.env.DATABASE_SSL_CA_PATH || '').trim();

  if (appTimezone !== 'Asia/Kolkata') {
    throw new Error('Invalid APP_TIMEZONE environment variable: must be Asia/Kolkata.');
  }

  if (requireDatabaseUrl && !databaseUrl) {
    throw new Error('Missing required environment variable: DATABASE_URL.');
  }

  if (databaseUrl && !/^postgres(ql)?:\/\//i.test(databaseUrl)) {
    throw new Error('Invalid DATABASE_URL format: must start with postgresql:// or postgres://.');
  }

  return {
    port,
    nodeEnv,
    corsOrigin,
    appTimezone,
    databaseUrl,
    databaseSslCaPath,
  };
}

export const env = loadEnv({ requireDatabaseUrl: false });
