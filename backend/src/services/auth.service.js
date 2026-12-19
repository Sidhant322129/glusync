import bcrypt from 'bcrypt';
import { getPool } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { createGoogleTokenVerifier } from '../utils/googleAuth.js';
import {
  signAccessToken,
  signGoogleLinkToken,
  verifyGoogleLinkToken,
} from '../utils/jwt.js';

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
    hasPassword: Boolean(row.password_hash),
    googleLinked: Boolean(row.google_sub),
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
  transactionRunner,
  bcryptRounds = env.bcryptRounds,
  jwtSecret,
  jwtExpiresIn,
  googleClientId,
  googleClientSecret,
  verifyGoogleToken = createGoogleTokenVerifier(),
} = {}) {
  let dummyHashPromise = null;

  async function runInTransaction(callback) {
    if (typeof transactionRunner === 'function') {
      return transactionRunner(callback);
    }
    if (queryFn !== defaultQuery) {
      return callback(queryFn);
    }
    const pool = getPool();
    if (!pool) {
      throw new AppError('Database is not configured.', 500);
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback((text, params) => client.query(text, params));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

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
           RETURNING id, name, email, password_hash, google_sub, created_at, updated_at`,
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
        `SELECT id, name, email, password_hash, google_sub, created_at, updated_at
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
    async loginWithGoogle({ code, credential }) {
      const activeClientId = googleClientId !== undefined ? googleClientId : env.googleClientId;
      const activeClientSecret =
        googleClientSecret !== undefined ? googleClientSecret : env.googleClientSecret;

      if (!activeClientId) {
        throw new AppError('Google authentication is not configured.', 503);
      }

      let verified;
      if (code) {
        if (!activeClientSecret || typeof verifyGoogleToken.exchangeCode !== 'function') {
          throw new AppError('Google authentication is not configured.', 503);
        }
        verified = await verifyGoogleToken.exchangeCode(code, activeClientId, activeClientSecret);
      } else {
        verified = await verifyGoogleToken(credential, activeClientId);
      }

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
        if (!existing.google_sub && existing.password_hash) {
          const activeJwtSecret = jwtSecret !== undefined ? jwtSecret : env.jwtSecret;
          const linkToken = signGoogleLinkToken(
            {
              userId: existing.id,
              googleSub: verified.sub,
              email: existing.email,
            },
            { secret: activeJwtSecret }
          );
          throw new AppError(
            'An account with this email already exists. Please sign in using your email and password, or confirm your password to link Google Sign-In.',
            409,
            {
              code: 'ACCOUNT_LINK_REQUIRED',
              linkToken,
              email: existing.email,
            }
          );
        }
        throw new AppError(
          'This email is already linked to a different Google account.',
          409
        );
      }

      // 3. Create new Google-only account (password_hash = NULL)
      try {
        const inserted = await queryFn(
          `INSERT INTO public.users (name, email, google_sub)
           VALUES ($1, $2, $3)
           RETURNING id, name, email, password_hash, google_sub, created_at, updated_at`,
          [verified.name, verified.email, verified.sub]
        );
        return issueTokenForUser(inserted.rows[0]);
      } catch (error) {
        if (error?.code === '23505') {
          if (error.constraint === 'users_google_sub_unique') {
            const retrySub = await queryFn(
              `SELECT id, name, email, password_hash, google_sub, created_at, updated_at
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
              `SELECT id, name, email, password_hash, google_sub, created_at, updated_at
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
     * Completes Google account linking for an existing password-based user after
     * verifying both the short-lived signed linkToken and the user's password.
     */
    async linkGoogleWithPassword({ linkToken, password }) {
      const activeJwtSecret = jwtSecret !== undefined ? jwtSecret : env.jwtSecret;
      let decoded;
      try {
        decoded = verifyGoogleLinkToken(linkToken, { secret: activeJwtSecret });
      } catch {
        throw new AppError(
          'Your Google linking session expired or is invalid. Please try again.',
          401
        );
      }

      return runInTransaction(async (txQuery) => {
        const result = await txQuery(
          `SELECT id, name, email, password_hash, google_sub, created_at, updated_at
           FROM public.users
           WHERE id = $1
           FOR UPDATE`,
          [decoded.userId]
        );
        const user = result.rows[0];
        if (!user || !user.password_hash) {
          throw new AppError('Authentication required.', 401);
        }

        const passwordMatches = await bcrypt.compare(password, user.password_hash);
        if (!passwordMatches) {
          throw new AppError('Invalid password. Please enter your current GluSync password.', 401);
        }

        if (user.google_sub && user.google_sub !== decoded.googleSub) {
          throw new AppError('This account is already linked to a different Google account.', 409);
        }

        try {
          const updated = await txQuery(
            `UPDATE public.users
             SET google_sub = $1
             WHERE id = $2
             RETURNING id, name, email, password_hash, google_sub, created_at, updated_at`,
            [decoded.googleSub, user.id]
          );
          return issueTokenForUser(updated.rows[0]);
        } catch (error) {
          if (error?.code === '23505' && error.constraint === 'users_google_sub_unique') {
            throw new AppError(
              'This Google account is already linked to another GluSync account.',
              409
            );
          }
          throw error;
        }
      });
    },

    /**
     * Links a verified Google identity to an already-authenticated GluSync user.
     */
    async linkGoogleToAuthenticatedUser(userId, { code, credential }) {
      const activeClientId = googleClientId !== undefined ? googleClientId : env.googleClientId;
      const activeClientSecret =
        googleClientSecret !== undefined ? googleClientSecret : env.googleClientSecret;

      if (!activeClientId) {
        throw new AppError('Google authentication is not configured.', 503);
      }

      let verified;
      if (code) {
        if (!activeClientSecret || typeof verifyGoogleToken.exchangeCode !== 'function') {
          throw new AppError('Google authentication is not configured.', 503);
        }
        verified = await verifyGoogleToken.exchangeCode(code, activeClientId, activeClientSecret);
      } else {
        verified = await verifyGoogleToken(credential, activeClientId);
      }

      return runInTransaction(async (txQuery) => {
        const result = await txQuery(
          `SELECT id, name, email, password_hash, google_sub, created_at, updated_at
           FROM public.users
           WHERE id = $1
           FOR UPDATE`,
          [userId]
        );
        const user = result.rows[0];
        if (!user) {
          throw new AppError('Authentication required.', 401);
        }

        if (verified.email !== user.email) {
          throw new AppError(
            'Google account email must match your GluSync account email.',
            409
          );
        }

        if (user.google_sub && user.google_sub !== verified.sub) {
          throw new AppError('This account is already linked to a different Google account.', 409);
        }

        try {
          const updated = await txQuery(
            `UPDATE public.users
             SET google_sub = $1
             WHERE id = $2
             RETURNING id, name, email, password_hash, google_sub, created_at, updated_at`,
            [verified.sub, user.id]
          );
          return sanitizeUser(updated.rows[0]);
        } catch (error) {
          if (error?.code === '23505' && error.constraint === 'users_google_sub_unique') {
            throw new AppError(
              'This Google account is already linked to another GluSync account.',
              409
            );
          }
          throw error;
        }
      });
    },

    /**
     * Unlinks Google Sign-In from an authenticated user, provided they still have a password.
     */
    async unlinkGoogleFromAuthenticatedUser(userId) {
      return runInTransaction(async (txQuery) => {
        const result = await txQuery(
          `SELECT id, name, email, password_hash, google_sub, created_at, updated_at
           FROM public.users
           WHERE id = $1
           FOR UPDATE`,
          [userId]
        );
        const user = result.rows[0];
        if (!user) {
          throw new AppError('Authentication required.', 401);
        }

        if (!user.google_sub) {
          return sanitizeUser(user);
        }

        if (!user.password_hash) {
          throw new AppError(
            'Cannot unlink Google because it is your only sign-in method.',
            400
          );
        }

        const updated = await txQuery(
          `UPDATE public.users
           SET google_sub = NULL
           WHERE id = $1
           RETURNING id, name, email, password_hash, google_sub, created_at, updated_at`,
          [user.id]
        );
        return sanitizeUser(updated.rows[0]);
      });
    },

    /**
     * Retrieves safe profile details for the authenticated user ID.
     */
    async getProfile(userId) {
      const result = await queryFn(
        `SELECT id, name, email, password_hash, google_sub, created_at, updated_at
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
