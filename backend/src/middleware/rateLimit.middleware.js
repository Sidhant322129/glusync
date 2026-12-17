import { rateLimit } from 'express-rate-limit';

/**
 * Rate limiter for user registration: 5 requests per IP per 15 minutes.
 * @param {object} [overrides]
 */
export function createRegisterLimiter(overrides = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'Too many registration attempts. Please try again later.',
    },
    ...overrides,
  });
}

/**
 * Rate limiter for user login: 10 requests per IP per 15 minutes.
 * @param {object} [overrides]
 */
export function createLoginLimiter(overrides = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'Too many login attempts. Please try again later.',
    },
    ...overrides,
  });
}
