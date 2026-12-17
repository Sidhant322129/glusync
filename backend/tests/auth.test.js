import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { JWT_AUDIENCE, JWT_ISSUER } from '../src/utils/jwt.js';

const TEST_JWT_SECRET = 'test-secret-key-with-at-least-32-bytes-of-entropy-123456';
const TEST_BCRYPT_ROUNDS = 4;

/**
 * In-memory parameterized-SQL store simulating public.users for isolated unit tests.
 */
function createMockAuthDb() {
  const usersById = new Map();
  const usersByEmail = new Map();

  async function queryFn(sql, params = []) {
    const normalizedSql = sql.replace(/\s+/g, ' ').trim();

    if (normalizedSql.startsWith('INSERT INTO public.users')) {
      const [name, email, passwordHash] = params;
      if (usersByEmail.has(email)) {
        const err = new Error('duplicate key value violates unique constraint "users_email_unique"');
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
        created_at: now,
        updated_at: now,
      };
      usersById.set(row.id, row);
      usersByEmail.set(row.email, row);
      return {
        rows: [
          {
            id: row.id,
            name: row.name,
            email: row.email,
            created_at: row.created_at,
            updated_at: row.updated_at,
          },
        ],
      };
    }

    if (normalizedSql.includes('FROM public.users WHERE email = $1')) {
      const [email] = params;
      const row = usersByEmail.get(email);
      return { rows: row ? [row] : [] };
    }

    if (normalizedSql.includes('FROM public.users WHERE id = $1')) {
      const [id] = params;
      const row = usersById.get(id);
      if (!row) return { rows: [] };
      return {
        rows: [
          {
            id: row.id,
            name: row.name,
            email: row.email,
            created_at: row.created_at,
            updated_at: row.updated_at,
          },
        ],
      };
    }

    throw new Error(`Unexpected SQL in mock DB: ${normalizedSql}`);
  }

  return { queryFn, usersByEmail };
}

function buildTestApp({
  queryFn,
  registerLimiterOptions = { limit: 50 },
  loginLimiterOptions = { limit: 50 },
} = {}) {
  const db = queryFn ? { queryFn } : createMockAuthDb();
  const app = createApp({
    dbHealthCheck: async () => ({
      configured: true,
      connected: true,
      message: 'Connected to PostgreSQL',
    }),
    authOptions: {
      queryFn: db.queryFn,
      bcryptRounds: TEST_BCRYPT_ROUNDS,
      jwtSecret: TEST_JWT_SECRET,
      jwtExpiresIn: '1h',
      registerLimiterOptions,
      loginLimiterOptions,
    },
  });
  return { app, db };
}

describe('GluSync Phase 3 Authentication & Security Tests', () => {
  it('registers a valid user, hashes password with bcrypt, and omits password_hash and token', async () => {
    const { app, db } = buildTestApp();

    const res = await request(app).post('/api/auth/register').send({
      name: '  Alice Johnson  ',
      email: '  Alice@Example.com  ',
      password: 'ValidPassword#1',
    });

    assert.equal(res.status, 201);
    assert.ok(res.body.user.id);
    assert.equal(res.body.user.name, 'Alice Johnson');
    assert.equal(res.body.user.email, 'alice@example.com');
    assert.equal(res.body.user.password_hash, undefined);
    assert.equal(res.body.token, undefined);

    const stored = db.usersByEmail.get('alice@example.com');
    assert.ok(stored.password_hash.startsWith('$2b$'));
    assert.notEqual(stored.password_hash, 'ValidPassword#1');
    assert.equal(await bcrypt.compare('ValidPassword#1', stored.password_hash), true);
  });

  it('rejects duplicate email and case-insensitive normalized duplicate email with 409', async () => {
    const { app } = buildTestApp();

    await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'ValidPassword#1',
    });

    const dupExact = await request(app).post('/api/auth/register').send({
      name: 'Alice Two',
      email: 'alice@example.com',
      password: 'ValidPassword#2',
    });
    assert.equal(dupExact.status, 409);

    const dupCase = await request(app).post('/api/auth/register').send({
      name: 'Alice Three',
      email: '  ALICE@Example.COM ',
      password: 'ValidPassword#3',
    });
    assert.equal(dupCase.status, 409);
  });

  it('validates registration fields: missing/blank name, invalid email, short/missing/>72-byte password, extra fields', async () => {
    const { app } = buildTestApp();

    const missingName = await request(app).post('/api/auth/register').send({
      email: 'u1@example.com',
      password: 'ValidPassword#1',
    });
    assert.equal(missingName.status, 400);

    const blankName = await request(app).post('/api/auth/register').send({
      name: '   ',
      email: 'u2@example.com',
      password: 'ValidPassword#1',
    });
    assert.equal(blankName.status, 400);

    const invalidEmail = await request(app).post('/api/auth/register').send({
      name: 'User',
      email: 'not-an-email',
      password: 'ValidPassword#1',
    });
    assert.equal(invalidEmail.status, 400);

    const missingPass = await request(app).post('/api/auth/register').send({
      name: 'User',
      email: 'u3@example.com',
    });
    assert.equal(missingPass.status, 400);

    const shortPass = await request(app).post('/api/auth/register').send({
      name: 'User',
      email: 'u4@example.com',
      password: 'short7',
    });
    assert.equal(shortPass.status, 400);

    // 70 ASCII bytes + 3-byte UTF-8 '€' = 73 bytes > 72-byte bcrypt limit
    const tooLongUtf8Pass = await request(app).post('/api/auth/register').send({
      name: 'User',
      email: 'u5@example.com',
      password: `${'a'.repeat(70)}€`,
    });
    assert.equal(tooLongUtf8Pass.status, 400);

    const extraField = await request(app).post('/api/auth/register').send({
      name: 'User',
      email: 'u6@example.com',
      password: 'ValidPassword#1',
      role: 'admin',
    });
    assert.equal(extraField.status, 400);
  });

  it('logs in with valid credentials, returns HS256 JWT without password_hash, and rejects bad credentials identically', async () => {
    const { app } = buildTestApp();

    await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'BobPassword#1',
    });

    const okLogin = await request(app).post('/api/auth/login').send({
      email: '  BOB@Example.com ',
      password: 'BobPassword#1',
    });
    assert.equal(okLogin.status, 200);
    assert.ok(okLogin.body.token);
    assert.equal(okLogin.body.user.email, 'bob@example.com');
    assert.equal(okLogin.body.user.password_hash, undefined);

    const decoded = jwt.verify(okLogin.body.token, TEST_JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    assert.equal(decoded.sub, okLogin.body.user.id);
    assert.equal(decoded.password, undefined);
    assert.equal(decoded.password_hash, undefined);

    const wrongPass = await request(app).post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'WrongPassword#1',
    });
    assert.equal(wrongPass.status, 401);
    assert.equal(wrongPass.body.error, 'Invalid email or password.');

    const nonexistent = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'WrongPassword#1',
    });
    assert.equal(nonexistent.status, 401);
    assert.equal(nonexistent.body.error, 'Invalid email or password.');
    assert.deepEqual(wrongPass.body, nonexistent.body);
  });

  it('handles SQL injection-like input safely on login and register', async () => {
    const { app } = buildTestApp();

    const sqliBadEmail = await request(app).post('/api/auth/login').send({
      email: "admin@example.com' OR '1'='1",
      password: 'Password#1',
    });
    assert.equal(sqliBadEmail.status, 400);

    const sqliValidFormatEmail = await request(app).post('/api/auth/login').send({
      email: 'sqli.test+or1@example.com',
      password: "' OR '1'='1",
    });
    assert.equal(sqliValidFormatEmail.status, 401);
    assert.equal(sqliValidFormatEmail.body.error, 'Invalid email or password.');
  });

  it('protects GET /api/auth/me against missing, malformed, expired, tampered, wrong-secret, wrong-claim, wrong-alg, and nonexistent-user tokens', async () => {
    const { app } = buildTestApp();

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Carol',
      email: 'carol@example.com',
      password: 'CarolPassword#1',
    });
    const userId = reg.body.user.id;

    const login = await request(app).post('/api/auth/login').send({
      email: 'carol@example.com',
      password: 'CarolPassword#1',
    });
    const validToken = login.body.token;

    // Valid token
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${validToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.id, userId);
    assert.equal(meRes.body.user.email, 'carol@example.com');
    assert.equal(meRes.body.user.password_hash, undefined);

    // Missing token
    assert.equal((await request(app).get('/api/auth/me')).status, 401);

    // Malformed headers
    for (const header of ['Basic abc', 'Bearer', 'Bearer ', 'Bearer part1 part2']) {
      const r = await request(app).get('/api/auth/me').set('Authorization', header);
      assert.equal(r.status, 401);
    }

    // Expired token
    const expiredToken = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      subject: userId,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: -10,
    });
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expiredToken}`)).status,
      401
    );

    // Tampered token
    const parts = validToken.split('.');
    const tampered = `${parts[0]}.${parts[1]}.tamperedsig`;
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${tampered}`)).status,
      401
    );

    // Wrong signing secret
    const wrongSecretToken = jwt.sign({}, 'another-secret-key-with-at-least-32-bytes-entropy', {
      algorithm: 'HS256',
      subject: userId,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: '1h',
    });
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${wrongSecretToken}`)).status,
      401
    );

    // Incorrect issuer / audience
    const wrongIssToken = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      subject: userId,
      issuer: 'other-issuer',
      audience: JWT_AUDIENCE,
      expiresIn: '1h',
    });
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${wrongIssToken}`)).status,
      401
    );

    const wrongAudToken = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      subject: userId,
      issuer: JWT_ISSUER,
      audience: 'other-client',
      expiresIn: '1h',
    });
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${wrongAudToken}`)).status,
      401
    );

    // Missing subject / invalid UUID subject / missing exp
    const noSubToken = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: '1h',
    });
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${noSubToken}`)).status,
      401
    );

    const nonUuidSubToken = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      subject: 'not-a-uuid',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: '1h',
    });
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${nonUuidSubToken}`)).status,
      401
    );

    const noExpToken = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      subject: userId,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${noExpToken}`)).status,
      401
    );

    // Unsupported algorithm (HS512)
    const hs512Token = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS512',
      subject: userId,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: '1h',
    });
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${hs512Token}`)).status,
      401
    );

    // Valid token for nonexistent user
    const missingUserToken = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      subject: crypto.randomUUID(),
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: '1h',
    });
    assert.equal(
      (await request(app).get('/api/auth/me').set('Authorization', `Bearer ${missingUserToken}`)).status,
      401
    );
  });

  it('enforces registration (5/15m) and login (10/15m) rate limits returning 429', async () => {
    const { app } = buildTestApp({
      registerLimiterOptions: {},
      loginLimiterOptions: {},
    });

    for (let i = 0; i < 5; i += 1) {
      const r = await request(app).post('/api/auth/register').send({
        name: `User ${i}`,
        email: `rl${i}@example.com`,
        password: 'ValidPassword#1',
      });
      assert.equal(r.status, 201);
    }
    const blockedReg = await request(app).post('/api/auth/register').send({
      name: 'User 6',
      email: 'rl6@example.com',
      password: 'ValidPassword#1',
    });
    assert.equal(blockedReg.status, 429);

    for (let i = 0; i < 10; i += 1) {
      const r = await request(app).post('/api/auth/login').send({
        email: 'rl0@example.com',
        password: 'WrongPassword#1',
      });
      assert.equal(r.status, 401);
    }
    const blockedLogin = await request(app).post('/api/auth/login').send({
      email: 'rl0@example.com',
      password: 'WrongPassword#1',
    });
    assert.equal(blockedLogin.status, 429);
  });

  it('sanitizes unexpected database errors without leaking internals', async () => {
    const { app } = buildTestApp({
      queryFn: async () => {
        throw new Error('ECONNREFUSED postgres://secret:pass@db.internal:5432/glusync');
      },
    });

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Dave',
      email: 'dave@example.com',
      password: 'ValidPassword#1',
    });
    assert.equal(regRes.status, 500);
    assert.equal(regRes.body.error, 'Internal Server Error');
    assert.ok(!JSON.stringify(regRes.body).includes('secret'));
  });

  it('keeps existing health endpoints functional', async () => {
    const { app } = buildTestApp();
    assert.equal((await request(app).get('/health')).status, 200);
    assert.equal((await request(app).get('/health/ready')).status, 200);
    assert.equal((await request(app).get('/api/health')).status, 200);
  });
});
