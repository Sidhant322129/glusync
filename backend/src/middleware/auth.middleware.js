import { env } from '../config/env.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Creates Express middleware that authenticates Bearer JWTs and attaches req.user.id.
 * @param {object} [options]
 * @param {string} [options.jwtSecret]
 */
export function createAuthMiddleware({ jwtSecret } = {}) {
  return (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const token = authHeader.slice(7);
    if (!token || /\s/.test(token)) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    try {
      const { userId } = verifyAccessToken(token, {
        secret: jwtSecret || env.jwtSecret,
      });
      req.user = { id: userId };
      return next();
    } catch {
      return res.status(401).json({ error: 'Authentication required.' });
    }
  };
}
