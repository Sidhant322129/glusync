import dotenv from 'dotenv';

dotenv.config();

const INSECURE_SECRET_PATTERNS = [
  'replace-with',
  'change-me',
  'changeme',
  'your-secret',
  'default-secret',
  'jwt-secret',
];

/**
 * Validates that a JWT secret is present, at least 32 bytes (256 bits), and not a placeholder.
 * @param {string} secret
 */
export function assertSecureJwtSecret(secret) {
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error(
      'Invalid JWT_SECRET environment variable: must be at least 32 bytes (256 bits).'
    );
  }
  const lower = secret.toLowerCase();
  if (INSECURE_SECRET_PATTERNS.some((pattern) => lower.includes(pattern))) {
    throw new Error('Insecure JWT_SECRET placeholder detected.');
  }
}

/**
 * Parses and validates environment variables for the GluSync backend.
 * Never logs or exposes secret values in error messages.
 * @param {object} [options]
 * @param {boolean} [options.requireDatabaseUrl]
 * @param {boolean} [options.requireJwtSecret]
 */
export function loadEnv({
  requireDatabaseUrl = process.env.NODE_ENV !== 'test',
  requireJwtSecret = process.env.NODE_ENV !== 'test',
} = {}) {
  const rawPort = process.env.PORT || '5000';
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      'Invalid PORT environment variable: must be an integer between 1 and 65535.'
    );
  }

  const nodeEnv = process.env.NODE_ENV || 'development';
  const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
  const appTimezone = (process.env.APP_TIMEZONE || 'Asia/Kolkata').trim();
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const databaseSslCaPath = (process.env.DATABASE_SSL_CA_PATH || '').trim();
  const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const googleClientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();

  const jwtSecret = (process.env.JWT_SECRET || '').trim();
  const jwtExpiresIn = (process.env.JWT_EXPIRES_IN || '1h').trim();
  const rawBcryptRounds = process.env.BCRYPT_ROUNDS || '12';
  const bcryptRounds = Number(rawBcryptRounds);

  if (appTimezone !== 'Asia/Kolkata') {
    throw new Error('Invalid APP_TIMEZONE environment variable: must be Asia/Kolkata.');
  }

  if (requireDatabaseUrl && !databaseUrl) {
    throw new Error('Missing required environment variable: DATABASE_URL.');
  }

  if (databaseUrl && !/^postgres(ql)?:\/\//i.test(databaseUrl)) {
    throw new Error(
      'Invalid DATABASE_URL format: must start with postgresql:// or postgres://.'
    );
  }

  if (requireJwtSecret || jwtSecret) {
    assertSecureJwtSecret(jwtSecret);
  }

  if (!jwtExpiresIn) {
    throw new Error('Invalid JWT_EXPIRES_IN environment variable: cannot be empty.');
  }

  const minRounds = nodeEnv === 'test' ? 4 : 10;
  const maxRounds = 14;
  if (!Number.isInteger(bcryptRounds) || bcryptRounds < minRounds || bcryptRounds > maxRounds) {
    throw new Error(
      `Invalid BCRYPT_ROUNDS environment variable: must be an integer between ${minRounds} and ${maxRounds}.`
    );
  }

  return {
    port,
    nodeEnv,
    corsOrigin,
    appTimezone,
    databaseUrl,
    databaseSslCaPath,
    googleClientId,
    googleClientSecret,
    jwtSecret,
    jwtExpiresIn,
    bcryptRounds,
  };
}

export const env = loadEnv({ requireDatabaseUrl: false, requireJwtSecret: false });
