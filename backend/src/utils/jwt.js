import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const JWT_ALGORITHM = 'HS256';
export const JWT_ISSUER = 'glusync-api';
export const JWT_AUDIENCE = 'glusync-client';
export const JWT_LINK_AUDIENCE = 'glusync-link';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Signs an access JWT containing only standard claims and the user's UUID subject.
 * @param {string} userId
 * @param {object} [options]
 * @param {string} [options.secret]
 * @param {string} [options.expiresIn]
 * @returns {string}
 */
export function signAccessToken(
  userId,
  { secret = env.jwtSecret, expiresIn = env.jwtExpiresIn } = {}
) {
  if (!secret) {
    throw new Error('JWT signing secret is not configured.');
  }

  return jwt.sign({}, secret, {
    algorithm: JWT_ALGORITHM,
    subject: userId,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn,
  });
}

/**
 * Verifies an access JWT using HS256, issuer, audience, expiration, and UUID subject checks.
 * @param {string} token
 * @param {object} [options]
 * @param {string} [options.secret]
 * @returns {{ userId: string, exp: number }}
 */
export function verifyAccessToken(token, { secret = env.jwtSecret } = {}) {
  if (!secret) {
    throw new Error('JWT verification secret is not configured.');
  }

  const payload = jwt.verify(token, secret, {
    algorithms: [JWT_ALGORITHM],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.sub !== 'string' ||
    !UUID_REGEX.test(payload.sub) ||
    typeof payload.exp !== 'number'
  ) {
    throw new Error('Invalid token claims.');
  }

  return {
    userId: payload.sub,
    exp: payload.exp,
  };
}

/**
 * Signs a short-lived, single-purpose token binding a verified Google sub to an existing user
 * until the user confirms their existing account password.
 */
export function signGoogleLinkToken(
  { userId, googleSub, email },
  { secret = env.jwtSecret, expiresIn = '5m' } = {}
) {
  if (!secret) {
    throw new Error('JWT signing secret is not configured.');
  }

  return jwt.sign({ purpose: 'google_link', googleSub, email }, secret, {
    algorithm: JWT_ALGORITHM,
    subject: userId,
    issuer: JWT_ISSUER,
    audience: JWT_LINK_AUDIENCE,
    expiresIn,
  });
}

/**
 * Verifies a short-lived Google account-linking token.
 */
export function verifyGoogleLinkToken(token, { secret = env.jwtSecret } = {}) {
  if (!secret) {
    throw new Error('JWT verification secret is not configured.');
  }

  const payload = jwt.verify(token, secret, {
    algorithms: [JWT_ALGORITHM],
    issuer: JWT_ISSUER,
    audience: JWT_LINK_AUDIENCE,
  });

  if (
    !payload ||
    typeof payload !== 'object' ||
    payload.purpose !== 'google_link' ||
    typeof payload.sub !== 'string' ||
    !UUID_REGEX.test(payload.sub) ||
    typeof payload.googleSub !== 'string' ||
    !payload.googleSub.trim() ||
    typeof payload.email !== 'string' ||
    !payload.email.trim() ||
    typeof payload.exp !== 'number'
  ) {
    throw new Error('Invalid Google linking token.');
  }

  return {
    userId: payload.sub,
    googleSub: payload.googleSub.trim(),
    email: payload.email.trim().toLowerCase(),
    exp: payload.exp,
  };
}
