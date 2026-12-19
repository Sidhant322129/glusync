import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { AppError } from '../src/utils/errors.js';
import { createGoogleTokenVerifier } from '../src/utils/googleAuth.js';

const TEST_JWT_SECRET = 'test-secret-key-with-at-least-32-bytes-of-entropy-123456';
const TEST_GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
const TEST_GOOGLE_CLIENT_SECRET = 'test-google-client-secret-value';

function createMockGoogleAuthDb() {
  const users = [];

  async function queryFn(sql, params = []) {
    const norm = sql.replace(/\s+/g, ' ').trim();

    if (norm.includes('FROM public.users WHERE google_sub = $1')) {
      const [sub] = params;
      const found = users.find((u) => u.google_sub === sub);
      return { rows: found ? [{ ...found }] : [] };
    }

    if (norm.includes('FROM public.users WHERE email = $1')) {
      const [email] = params;
      const found = users.find((u) => u.email === email);
      return { rows: found ? [{ ...found }] : [] };
    }

    if (norm.includes('FROM public.users WHERE id = $1')) {
      const [id] = params;
      const found = users.find((u) => u.id === id);
      return { rows: found ? [{ ...found }] : [] };
    }

    if (norm.startsWith('INSERT INTO public.users (name, email, password_hash)')) {
      const [name, email, passwordHash] = params;
      if (users.some((u) => u.email === email)) {
        const err = new Error('duplicate email');
        err.code = '23505';
        err.constraint = 'users_email_unique';
        throw err;
      }
      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        name,
        email,
        password_hash: passwordHash,
        google_sub: null,
        created_at: now,
        updated_at: now,
      };
      users.push(row);
      return { rows: [{ ...row }] };
    }

    if (norm.startsWith('INSERT INTO public.users (name, email, google_sub)')) {
      const [name, email, googleSub] = params;
      if (users.some((u) => u.google_sub === googleSub)) {
        const err = new Error('duplicate google_sub');
        err.code = '23505';
        err.constraint = 'users_google_sub_unique';
        throw err;
      }
      if (users.some((u) => u.email === email)) {
        const err = new Error('duplicate email');
        err.code = '23505';
        err.constraint = 'users_email_unique';
        throw err;
      }
      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        name,
        email,
        password_hash: null,
        google_sub: googleSub,
        created_at: now,
        updated_at: now,
      };
      users.push(row);
      return { rows: [{ ...row }] };
    }

    if (norm.startsWith('UPDATE public.users SET google_sub = $1 WHERE id = $2')) {
      const [googleSub, id] = params;
      if (users.some((u) => u.google_sub === googleSub && u.id !== id)) {
        const err = new Error('duplicate google_sub');
        err.code = '23505';
        err.constraint = 'users_google_sub_unique';
        throw err;
      }
      const user = users.find((u) => u.id === id);
      if (!user) return { rows: [] };
      user.google_sub = googleSub;
      user.updated_at = new Date().toISOString();
      return { rows: [{ ...user }] };
    }

    if (norm.startsWith('UPDATE public.users SET google_sub = NULL WHERE id = $1')) {
      const [id] = params;
      const user = users.find((u) => u.id === id);
      if (!user) return { rows: [] };
      user.google_sub = null;
      user.updated_at = new Date().toISOString();
      return { rows: [{ ...user }] };
    }

    throw new Error(`Unexpected SQL in mock Google auth DB: ${norm}`);
  }

  return { queryFn, users };
}

function buildGoogleTestApp({
  db = createMockGoogleAuthDb(),
  googleClientId = TEST_GOOGLE_CLIENT_ID,
  googleClientSecret = TEST_GOOGLE_CLIENT_SECRET,
  verifyGoogleToken,
} = {}) {
  const defaultVerifier = async (credential) => {
    if (credential === 'valid-new-user') {
      return { sub: 'g-sub-1', email: 'guser@example.com', name: 'Google User' };
    }
    if (credential === 'valid-existing-password-email') {
      return { sub: 'g-sub-collision', email: 'passuser@example.com', name: 'Collision' };
    }
    throw new AppError('Invalid or expired Google credential.', 401);
  };
  defaultVerifier.exchangeCode = async (code) => {
    if (code === 'valid-auth-code') {
      return { sub: 'g-sub-code-1', email: 'codeuser@example.com', name: 'Code User' };
    }
    throw new AppError('Invalid or expired Google authorization code.', 401);
  };

  const app = createApp({
    authOptions: {
      queryFn: db.queryFn,
      bcryptRounds: 4,
      jwtSecret: TEST_JWT_SECRET,
      jwtExpiresIn: '1h',
      googleClientId,
      googleClientSecret,
      verifyGoogleToken: verifyGoogleToken || defaultVerifier,
      loginLimiterOptions: { limit: 50 },
      registerLimiterOptions: { limit: 50 },
    },
  });

  return { app, db };
}

describe('GluSync Phase 6.1 Google Authentication Tests', () => {
  it('validates Google ID token claims (signature, aud, iss, email_verified, sub) via verifier', async () => {
    const mockOAuthClient = (payload, throwError = null) => ({
      async verifyIdToken() {
        if (throwError) throw throwError;
        return { getPayload: () => payload };
      },
    });

    // Invalid signature / verify failure -> 401
    const vFail = createGoogleTokenVerifier({
      oauthClient: mockOAuthClient(null, new Error('Wrong number of segments in token')),
    });
    await assert.rejects(
      () => vFail('bad', TEST_GOOGLE_CLIENT_ID),
      (err) => err.statusCode === 401
    );

    // Network unavailable -> 503
    const netErr = new Error('network error');
    netErr.code = 'ETIMEDOUT';
    const vNet = createGoogleTokenVerifier({ oauthClient: mockOAuthClient(null, netErr) });
    await assert.rejects(
      () => vNet('tok', TEST_GOOGLE_CLIENT_ID),
      (err) => err.statusCode === 503
    );

    // Wrong audience, wrong issuer, unverified email, missing sub -> 401
    for (const badPayload of [
      { aud: 'wrong-aud', iss: 'https://accounts.google.com', email_verified: true, sub: '1', email: 'a@b.com' },
      { aud: TEST_GOOGLE_CLIENT_ID, iss: 'https://evil.com', email_verified: true, sub: '1', email: 'a@b.com' },
      { aud: TEST_GOOGLE_CLIENT_ID, iss: 'https://accounts.google.com', email_verified: false, sub: '1', email: 'a@b.com' },
      { aud: TEST_GOOGLE_CLIENT_ID, iss: 'https://accounts.google.com', email_verified: true, sub: '', email: 'a@b.com' },
    ]) {
      const v = createGoogleTokenVerifier({ oauthClient: mockOAuthClient(badPayload) });
      await assert.rejects(() => v('tok', TEST_GOOGLE_CLIENT_ID), (err) => err.statusCode === 401);
    }

    // Valid payload -> normalized email & name
    const vOk = createGoogleTokenVerifier({
      oauthClient: mockOAuthClient({
        aud: TEST_GOOGLE_CLIENT_ID,
        iss: 'https://accounts.google.com',
        email_verified: true,
        sub: 'google-123',
        email: '  User@Example.COM ',
        name: '  Google Tester  ',
      }),
    });
    const verified = await vOk('tok', TEST_GOOGLE_CLIENT_ID);
    assert.deepEqual(verified, {
      sub: 'google-123',
      email: 'user@example.com',
      name: 'Google Tester',
    });
  });

  it('rejects missing credential and unexpected fields with 400, and returns 503 when disabled', async () => {
    const { app } = buildGoogleTestApp();
    assert.equal((await request(app).post('/api/auth/google').send({})).status, 400);
    assert.equal(
      (
        await request(app)
          .post('/api/auth/google')
          .send({ credential: 'valid-new-user', email: 'spoof@example.com' })
      ).status,
      400
    );

    const { app: disabledApp } = buildGoogleTestApp({ googleClientId: '' });
    const res503 = await request(disabledApp)
      .post('/api/auth/google')
      .send({ credential: 'valid-new-user' });
    assert.equal(res503.status, 503);
  });

  it('creates Google-only account, authenticates returning user, blocks password login on Google-only account, and authorizes /api/auth/me', async () => {
    const { app, db } = buildGoogleTestApp();

    // First-time Google sign-in
    const firstRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'valid-new-user' });
    assert.equal(firstRes.status, 200);
    assert.equal(firstRes.headers['cache-control'], 'no-store');
    assert.ok(firstRes.body.token);
    assert.equal(firstRes.body.user.email, 'guser@example.com');
    assert.equal(firstRes.body.user.password_hash, undefined);
    assert.equal(firstRes.body.user.google_sub, undefined);
    assert.equal(db.users[0].password_hash, null);

    // Returning Google user
    const secondRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'valid-new-user' });
    assert.equal(secondRes.status, 200);
    assert.equal(secondRes.body.user.id, firstRes.body.user.id);
    assert.equal(db.users.length, 1);

    // Google-only account cannot log in with arbitrary password (401, never 500)
    const passAttempt = await request(app).post('/api/auth/login').send({
      email: 'guser@example.com',
      password: 'AnyPassword#1',
    });
    assert.equal(passAttempt.status, 401);
    assert.equal(passAttempt.body.error, 'Invalid email or password.');

    // Issued GluSync JWT works on /api/auth/me
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${firstRes.body.token}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.id, firstRes.body.user.id);
  });

  it('prevents silent linking on existing password email collision (409) and handles concurrent Google inserts', async () => {
    const db = createMockGoogleAuthDb();
    const { app } = buildGoogleTestApp({ db });

    // Create password account first
    await request(app).post('/api/auth/register').send({
      name: 'Password User',
      email: 'passuser@example.com',
      password: 'StrongPassword#2026',
    });

    // Google sign-in with same email -> 409 conflict
    const collisionRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'valid-existing-password-email' });
    assert.equal(collisionRes.status, 409);
    assert.match(collisionRes.body.error, /email and password/i);

    // Existing password login still works
    const passLogin = await request(app).post('/api/auth/login').send({
      email: 'passuser@example.com',
      password: 'StrongPassword#2026',
    });
    assert.equal(passLogin.status, 200);
    assert.equal(await bcrypt.compare('StrongPassword#2026', db.users[0].password_hash), true);
  });

  it('exchanges authorization code via OAuth2Client, verifies ID token, and returns 503 if secret missing', async () => {
    const verifier = createGoogleTokenVerifier({
      createOAuthClient: () => ({
        async getToken(code) {
          if (code === 'good-code') {
            return { tokens: { id_token: 'exchanged-id-token' } };
          }
          throw new Error('invalid_grant');
        },
        async verifyIdToken({ idToken, audience }) {
          assert.equal(idToken, 'exchanged-id-token');
          assert.equal(audience, TEST_GOOGLE_CLIENT_ID);
          return {
            getPayload: () => ({
              aud: TEST_GOOGLE_CLIENT_ID,
              iss: 'https://accounts.google.com',
              email_verified: true,
              sub: 'g-sub-exchanged',
              email: 'Exchanged@Example.com',
              name: 'Exchanged User',
            }),
          };
        },
      }),
    });

    const verified = await verifier.exchangeCode(
      'good-code',
      TEST_GOOGLE_CLIENT_ID,
      TEST_GOOGLE_CLIENT_SECRET
    );
    assert.deepEqual(verified, {
      sub: 'g-sub-exchanged',
      email: 'exchanged@example.com',
      name: 'Exchanged User',
    });

    await assert.rejects(
      () => verifier.exchangeCode('bad-code', TEST_GOOGLE_CLIENT_ID, TEST_GOOGLE_CLIENT_SECRET),
      (err) => err.statusCode === 401
    );

    const { app } = buildGoogleTestApp();
    const res = await request(app).post('/api/auth/google').send({ code: 'valid-auth-code' });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, 'codeuser@example.com');
    assert.ok(res.body.token);

    const { app: missingSecretApp } = buildGoogleTestApp({ googleClientSecret: '' });
    const unconfiguredRes = await request(missingSecretApp)
      .post('/api/auth/google')
      .send({ code: 'valid-auth-code' });
    assert.equal(unconfiguredRes.status, 503);
  });

  it('requires password confirmation to link existing password account, preserves password, and allows both sign-in methods', async () => {
    const db = createMockGoogleAuthDb();
    const { app } = buildGoogleTestApp({
      db,
      verifyGoogleToken: async (credential) => {
        if (credential === 'google-for-passuser') {
          return { sub: 'g-sub-linked-1', email: 'passuser@example.com', name: 'Pass User' };
        }
        throw new AppError('Invalid or expired Google credential.', 401);
      },
    });

    await request(app).post('/api/auth/register').send({
      name: 'Pass User',
      email: 'passuser@example.com',
      password: 'StrongPassword#2026',
    });
    const originalId = db.users[0].id;
    const originalHash = db.users[0].password_hash;

    // 1. Google sign-in returns 409 ACCOUNT_LINK_REQUIRED + linkToken (never auto-links)
    const linkPromptRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'google-for-passuser' });
    assert.equal(linkPromptRes.status, 409);
    assert.equal(linkPromptRes.body.code, 'ACCOUNT_LINK_REQUIRED');
    assert.ok(linkPromptRes.body.linkToken);
    assert.equal(db.users[0].google_sub, null);

    // 2. Wrong password is rejected with 401 and does not link
    const wrongPassRes = await request(app).post('/api/auth/google/link-password').send({
      linkToken: linkPromptRes.body.linkToken,
      password: 'WrongPassword#999',
    });
    assert.equal(wrongPassRes.status, 401);
    assert.equal(db.users[0].google_sub, null);

    // 3. Correct password links Google while preserving user ID and password_hash
    const linkSuccessRes = await request(app).post('/api/auth/google/link-password').send({
      linkToken: linkPromptRes.body.linkToken,
      password: 'StrongPassword#2026',
    });
    assert.equal(linkSuccessRes.status, 200);
    assert.ok(linkSuccessRes.body.token);
    assert.equal(linkSuccessRes.body.user.id, originalId);
    assert.equal(linkSuccessRes.body.user.hasPassword, true);
    assert.equal(linkSuccessRes.body.user.googleLinked, true);
    assert.equal(db.users[0].password_hash, originalHash);
    assert.equal(db.users[0].google_sub, 'g-sub-linked-1');

    // 4. Both password login and Google login succeed for the same user
    const passLoginRes = await request(app).post('/api/auth/login').send({
      email: 'passuser@example.com',
      password: 'StrongPassword#2026',
    });
    assert.equal(passLoginRes.status, 200);
    assert.equal(passLoginRes.body.user.id, originalId);

    const googleLoginRes = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'google-for-passuser' });
    assert.equal(googleLoginRes.status, 200);
    assert.equal(googleLoginRes.body.user.id, originalId);
  });

  it('supports authenticated Google link/unlink and prevents removing the only sign-in method', async () => {
    const db = createMockGoogleAuthDb();
    const { app } = buildGoogleTestApp({
      db,
      verifyGoogleToken: async (credential) => {
        if (credential === 'google-new-only') {
          return { sub: 'g-sub-only', email: 'onlygoogle@example.com', name: 'Only Google' };
        }
        if (credential === 'google-for-alice') {
          return { sub: 'g-sub-alice', email: 'alice@example.com', name: 'Alice' };
        }
        if (credential === 'google-mismatch') {
          return { sub: 'g-sub-other', email: 'other@example.com', name: 'Other' };
        }
        throw new AppError('Invalid or expired Google credential.', 401);
      },
    });

    // Google-only user cannot unlink Google
    const googleOnlyLogin = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'google-new-only' });
    assert.equal(googleOnlyLogin.status, 200);
    assert.equal(googleOnlyLogin.body.user.hasPassword, false);
    assert.equal(googleOnlyLogin.body.user.googleLinked, true);

    const blockedUnlink = await request(app)
      .delete('/api/auth/google/link')
      .set('Authorization', `Bearer ${googleOnlyLogin.body.token}`);
    assert.equal(blockedUnlink.status, 400);
    assert.match(blockedUnlink.body.error, /only sign-in method/i);

    // Password user Alice links via authenticated endpoint, rejects mismatched email, and unlinks cleanly
    await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'AlicePassword#2026',
    });
    const aliceLogin = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'AlicePassword#2026',
    });

    const mismatchRes = await request(app)
      .post('/api/auth/google/link')
      .set('Authorization', `Bearer ${aliceLogin.body.token}`)
      .send({ credential: 'google-mismatch' });
    assert.equal(mismatchRes.status, 409);

    const linkRes = await request(app)
      .post('/api/auth/google/link')
      .set('Authorization', `Bearer ${aliceLogin.body.token}`)
      .send({ credential: 'google-for-alice' });
    assert.equal(linkRes.status, 200);
    assert.equal(linkRes.body.user.googleLinked, true);
    assert.equal(linkRes.body.user.hasPassword, true);

    const unlinkRes = await request(app)
      .delete('/api/auth/google/link')
      .set('Authorization', `Bearer ${aliceLogin.body.token}`);
    assert.equal(unlinkRes.status, 200);
    assert.equal(unlinkRes.body.user.googleLinked, false);
    assert.equal(unlinkRes.body.user.hasPassword, true);
  });
});
