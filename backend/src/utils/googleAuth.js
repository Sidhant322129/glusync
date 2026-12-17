import { OAuth2Client } from 'google-auth-library';
import { AppError } from './errors.js';

const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

/**
 * Creates a Google ID token verifier using google-auth-library.
 * Validates cryptographic signature, audience, issuer, expiration, email_verified, and sub.
 * @param {object} [options]
 * @param {OAuth2Client} [options.oauthClient]
 */
export function createGoogleTokenVerifier({ oauthClient = new OAuth2Client() } = {}) {
  return async function verifyGoogleIdToken(credential, clientId) {
    if (!clientId) {
      throw new AppError('Google authentication is not configured.', 503);
    }

    let ticket;
    try {
      ticket = await oauthClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
    } catch (error) {
      const code = error?.code || '';
      const msg = (error?.message || '').toLowerCase();
      if (
        code === 'ENOTFOUND' ||
        code === 'ETIMEDOUT' ||
        code === 'ECONNRESET' ||
        code === 'ECONNREFUSED' ||
        msg.includes('network') ||
        msg.includes('fetch') ||
        msg.includes('certificate')
      ) {
        throw new AppError(
          'Google authentication is temporarily unavailable. Please try again.',
          503
        );
      }
      throw new AppError('Invalid or expired Google credential.', 401);
    }

    const payload = ticket?.getPayload?.();
    if (!payload) {
      throw new AppError('Invalid or expired Google credential.', 401);
    }

    if (payload.aud !== clientId || !GOOGLE_ISSUERS.has(payload.iss)) {
      throw new AppError('Invalid or expired Google credential.', 401);
    }

    if (payload.email_verified !== true) {
      throw new AppError('Google account email must be verified.', 401);
    }

    const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';

    if (!sub || !email || email.length > 254) {
      throw new AppError('Invalid or expired Google credential.', 401);
    }

    const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
    const name = (rawName || email.split('@')[0] || 'GluSync User').slice(0, 100);

    return { sub, email, name };
  };
}
