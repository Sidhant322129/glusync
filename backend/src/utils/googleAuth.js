import { OAuth2Client } from 'google-auth-library';
import { AppError } from './errors.js';

const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

function isTransientGoogleError(error) {
  const code = error?.code || '';
  const msg = (error?.message || '').toLowerCase();
  return (
    code === 'ENOTFOUND' ||
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === 'ECONNREFUSED' ||
    msg.includes('network') ||
    msg.includes('fetch') ||
    msg.includes('certificate')
  );
}

/**
 * Creates a Google ID token verifier and auth-code exchanger using google-auth-library.
 * Validates cryptographic signature, audience, issuer, expiration, email_verified, and sub.
 * @param {object} [options]
 * @param {OAuth2Client} [options.oauthClient]
 * @param {Function} [options.createOAuthClient]
 */
export function createGoogleTokenVerifier({
  oauthClient = new OAuth2Client(),
  createOAuthClient = (clientId, clientSecret) =>
    new OAuth2Client(clientId, clientSecret, 'postmessage'),
} = {}) {
  async function verifyIdTokenWithClient(client, credential, clientId) {
    let ticket;
    try {
      ticket = await client.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
    } catch (error) {
      if (isTransientGoogleError(error)) {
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
  }

  async function verifyGoogleIdToken(credential, clientId) {
    if (!clientId) {
      throw new AppError('Google authentication is not configured.', 503);
    }
    return verifyIdTokenWithClient(oauthClient, credential, clientId);
  }

  verifyGoogleIdToken.exchangeCode = async function exchangeGoogleCode(
    code,
    clientId,
    clientSecret
  ) {
    if (!clientId || !clientSecret) {
      throw new AppError('Google authentication is not configured.', 503);
    }

    const client = createOAuthClient(clientId, clientSecret);
    let tokens;
    try {
      const response = await client.getToken(code);
      tokens = response?.tokens;
    } catch (error) {
      if (isTransientGoogleError(error)) {
        throw new AppError(
          'Google authentication is temporarily unavailable. Please try again.',
          503
        );
      }
      throw new AppError('Invalid or expired Google authorization code.', 401);
    }

    const idToken = tokens?.id_token;
    if (!idToken) {
      throw new AppError('Google sign-in did not return a valid ID token.', 401);
    }

    return verifyIdTokenWithClient(client, idToken, clientId);
  };

  return verifyGoogleIdToken;
}
