import bcrypt from 'bcrypt';
import { getPool } from '../config/db.js';
import { env } from '../config/env.js';
import { signAccessToken } from '../utils/jwt.js';

export class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} statusCode
   */
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}

function defaultQuery(text, params) {
  const pool = getPool();
  if (!pool) {
    throw new AppError('Database is not configured.', 500);
  }
  return pool.query(text, params);
}

function sanitizeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Creates the authentication service with injectable dependencies for unit testing.
 * @param {object} [options]
 * @param {(text: string, params?: any[]) => Promise<{ rows: any[] }>} [options.queryFn]
 * @param {number} [options.bcryptRounds]
 * @param {string} [options.jwtSecret]
 * @param {string} [options.jwtExpiresIn]
 */
export function createAuthService({
  queryFn = defaultQuery,
  bcryptRounds = env.bcryptRounds,
  jwtSecret,
  jwtExpiresIn,
} = {}) {
  let dummyHashPromise = null;

  function getDummyHash() {
    if (!dummyHashPromise) {
      dummyHashPromise = bcrypt.hash('glusync-dummy-timing-guard', bcryptRounds);
    }
    return dummyHashPromise;
  }

  return {
    /**
     * Registers a new user with a bcrypt-hashed password.
     * Does not issue a JWT; login remains a separate step.
     */
    async register({ name, email, password }) {
      const passwordHash = await bcrypt.hash(password, bcryptRounds);

      try {
        const result = await queryFn(
          `INSERT INTO public.users (name, email, password_hash)
           VALUES ($1, $2, $3)
           RETURNING id, name, email, created_at, updated_at`,
          [name, email, passwordHash]
        );

        return sanitizeUser(result.rows[0]);
      } catch (error) {
        if (error?.code === '23505') {
          throw new AppError('An account with this email already exists.', 409);
        }
        throw error;
      }
    },

    /**
     * Authenticates a user and returns a signed HS256 JWT plus safe user details.
     * Performs a dummy bcrypt comparison when the email does not exist.
     */
    async login({ email, password }) {
      const result = await queryFn(
        `SELECT id, name, email, password_hash, created_at, updated_at
         FROM public.users
         WHERE email = $1`,
        [email]
      );

      const user = result.rows[0];
      if (!user) {
        const dummyHash = await getDummyHash();
        await bcrypt.compare(password, dummyHash);
        throw new AppError('Invalid email or password.', 401);
      }

      const passwordMatches = await bcrypt.compare(password, user.password_hash);
      if (!passwordMatches) {
        throw new AppError('Invalid email or password.', 401);
      }

      const token = signAccessToken(user.id, {
        secret: jwtSecret || env.jwtSecret,
        expiresIn: jwtExpiresIn || env.jwtExpiresIn,
      });

      return {
        token,
        user: sanitizeUser(user),
      };
    },

    /**
     * Retrieves safe profile details for the authenticated user ID.
     */
    async getProfile(userId) {
      const result = await queryFn(
        `SELECT id, name, email, created_at, updated_at
         FROM public.users
         WHERE id = $1`,
        [userId]
      );

      const user = result.rows[0];
      if (!user) {
        throw new AppError('Authentication required.', 401);
      }

      return sanitizeUser(user);
    },
  };
}
