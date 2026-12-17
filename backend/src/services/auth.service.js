import bcrypt from 'bcrypt';
import { getPool } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { createGoogleTokenVerifier } from '../utils/googleAuth.js';
import { signAccessToken } from '../utils/jwt.js';

export { AppError };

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
 * @param {string} [options.googleClientId]
 * @param {(credential: string, clientId: string) => Promise<{ sub: string, email: string, name: string }>} [options.verifyGoogleToken]
 */
export function createAuthService({
  queryFn = defaultQuery,
  bcryptRounds = env.bcryptRounds,
  jwtSecret,
  jwtExpiresIn,
  googleClientId,
  verifyGoogleToken = createGoogleTokenVerifier(),
} = {}) {
  let dummyHashPromise = null;

  function getDummyHash() {
    if (!dummyHashPromise) {
      dummyHashPromise = bcrypt.hash('glusync-dummy-timing-guard', bcryptRounds);
    }
    return dummyHashPromise;
  }

  function issueTokenForUser(user) {
    const token = signAccessToken(user.id, {
      secret: jwtSecret || env.jwtSecret,
      expiresIn: jwtExpiresIn || env.jwtExpiresIn,
    });
    return {
      token,
      user: sanitizeUser(user),
    };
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
     * Performs a dummy bcrypt comparison when the email does not exist or has no password_hash.
     */
    async login({ email, password }) {
      const result = await queryFn(
        `SELECT id, name, email, password_hash, created_at, updated_at
         FROM public.users
         WHERE email = $1`,
        [email]
      );

      const user = result.rows[0];
      if (!user || !user.password_hash) {
        const dummyHash = await getDummyHash();
        await bcrypt.compare(password, dummyHash);
        throw new AppError('Invalid email or password.', 401);
      }

      const passwordMatches = await bcrypt.compare(password, user.password_hash);
      if (!passwordMatches) {
        throw new AppError('Invalid email or password.', 401);
      }

      return issueTokenForUser(user);
    },

    /**
     * Verifies a Google ID token and authenticates or creates a Google-only account
     * using a conservative collision policy (never silently links password accounts).
     */
    async loginWithGoogle({ credential }) {
      const activeClientId = googleClientId !== undefined ? googleClientId : env.googleClientId;
      if (!activeClientId) {
        throw new AppError('Google authentication is not configured.', 503);
      }

      const verified = await verifyGoogleToken(credential, activeClientId);

      // 1. Existing user by verified Google subject
      const bySub = await queryFn(
        `SELECT id, name, email, password_hash, google_sub, created_at, updated_at
         FROM public.users
         WHERE google_sub = $1`,
        [verified.sub]
      );
      if (bySub.rows.length > 0) {
        return issueTokenForUser(bySub.rows[0]);
      }

      // 2. Check for existing account with the same normalized email
      const byEmail = await queryFn(
        `SELECT id, name, email, password_hash, google_sub, created_at, updated_at
         FROM public.users
         WHERE email = $1`,
        [verified.email]
      );
      if (byEmail.rows.length > 0) {
        const existing = byEmail.rows[0];
        if (!existing.google_sub) {
          throw new AppError(
            'An account with this email already exists. Please sign in using your email and password.',
            409
          );
        }
        throw new AppError(
          'An account with this email already exists. Please sign in using your existing method.',
          409
        );
      }

      // 3. Create new Google-only account (password_hash = NULL)
      try {
        const inserted = await queryFn(
          `INSERT INTO public.users (name, email, google_sub)
           VALUES ($1, $2, $3)
           RETURNING id, name, email, created_at, updated_at`,
          [verified.name, verified.email, verified.sub]
        );
        return issueTokenForUser(inserted.rows[0]);
      } catch (error) {
        if (error?.code === '23505') {
          if (error.constraint === 'users_google_sub_unique') {
            const retrySub = await queryFn(
              `SELECT id, name, email, created_at, updated_at
               FROM public.users
               WHERE google_sub = $1`,
              [verified.sub]
            );
            if (retrySub.rows.length > 0) {
              return issueTokenForUser(retrySub.rows[0]);
            }
          }
          if (error.constraint === 'users_email_unique') {
            const retryEmail = await queryFn(
              `SELECT id, name, email, google_sub, created_at, updated_at
               FROM public.users
               WHERE email = $1`,
              [verified.email]
            );
            if (retryEmail.rows[0]?.google_sub === verified.sub) {
              return issueTokenForUser(retryEmail.rows[0]);
            }
            throw new AppError(
              'An account with this email already exists. Please sign in using your email and password.',
              409
            );
          }
        }
        throw error;
      }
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
