import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

describe('GluSync API Phase 1 endpoints', () => {
  it('GET / returns API metadata', async () => {
    const app = createApp({
      dbHealthCheck: async () => ({
        configured: false,
        connected: false,
        message: 'Mocked DB check',
      }),
    });

    const response = await request(app).get('/');

    assert.equal(response.status, 200);
    assert.equal(response.body.name, 'GluSync API');
    assert.equal(response.body.tagline, 'Stay in sync with your health.');
    assert.equal(response.body.version, '1.0.0');
  });

  it('GET /health returns 200 independently of database state', async () => {
    const app = createApp({
      dbHealthCheck: async () => {
        throw new Error('DB should not be called by liveness probe');
      },
    });

    const response = await request(app).get('/health');

    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'ok');
    assert.equal(response.body.service, 'glusync-api');
    assert.ok(response.body.timestamp);
  });

  it('GET /health/ready returns 200 when database is connected', async () => {
    const app = createApp({
      dbHealthCheck: async () => ({
        configured: true,
        connected: true,
        message: 'Connected to PostgreSQL',
      }),
    });

    const response = await request(app).get('/health/ready');

    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'ready');
    assert.equal(response.body.database.configured, true);
    assert.equal(response.body.database.connected, true);
    assert.equal(response.body.database.message, 'Connected to PostgreSQL');
  });

  it('GET /health/ready returns 503 when database is unavailable', async () => {
    const app = createApp({
      dbHealthCheck: async () => ({
        configured: true,
        connected: false,
        message: 'Database connection unavailable',
      }),
    });

    const response = await request(app).get('/health/ready');

    assert.equal(response.status, 503);
    assert.equal(response.body.status, 'unavailable');
    assert.equal(response.body.database.connected, false);
  });

  it('GET /api/health returns service and database health status', async () => {
    const app = createApp({
      dbHealthCheck: async () => ({
        configured: true,
        connected: true,
        message: 'Connected to PostgreSQL',
      }),
    });

    const response = await request(app).get('/api/health');

    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'ok');
    assert.equal(response.body.service, 'glusync-api');
    assert.equal(response.body.database.configured, true);
    assert.equal(response.body.database.connected, true);
    assert.ok(response.body.timestamp);
  });

  it('sanitizes unexpected database errors without leaking credentials', async () => {
    const app = createApp({
      dbHealthCheck: async () => {
        throw new Error('connect ECONNREFUSED postgresql://postgres:supersecret@db.host:5432/postgres');
      },
    });

    const readyResponse = await request(app).get('/health/ready');
    assert.equal(readyResponse.status, 503);
    assert.equal(readyResponse.body.database.message, 'Database connection unavailable');
    assert.ok(!JSON.stringify(readyResponse.body).includes('supersecret'));

    const apiHealthResponse = await request(app).get('/api/health');
    assert.equal(apiHealthResponse.status, 200);
    assert.equal(apiHealthResponse.body.database.connected, false);
    assert.equal(apiHealthResponse.body.database.message, 'Database connection unavailable');
    assert.ok(!JSON.stringify(apiHealthResponse.body).includes('supersecret'));
  });

  it('returns 400 for invalid JSON payloads', async () => {
    const app = createApp();
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"invalid": ');

    assert.equal(response.status, 400);
    assert.equal(response.body.error, 'Invalid JSON payload');
  });

  it('returns 413 for oversized request bodies', async () => {
    const app = createApp();
    const oversizedPayload = { data: 'a'.repeat(120 * 1024) };

    const response = await request(app)
      .post('/api/health')
      .send(oversizedPayload);

    assert.equal(response.status, 413);
    assert.equal(response.body.error, 'Payload Too Large');
  });

  it('allows configured CORS origin', async () => {
    const app = createApp({ corsOrigin: 'http://localhost:5173' });

    const response = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173');

    assert.equal(response.status, 200);
    assert.equal(response.headers['access-control-allow-origin'], 'http://localhost:5173');
  });

  it('rejects unauthorized CORS origin', async () => {
    const app = createApp({ corsOrigin: 'http://localhost:5173' });

    const response = await request(app)
      .get('/health')
      .set('Origin', 'https://unauthorized.example.com');

    assert.equal(response.status, 403);
    assert.equal(response.headers['access-control-allow-origin'], undefined);
    assert.equal(response.body.error, 'Origin not allowed by CORS');
  });

  it('supports comma-separated CORS allowlist, OPTIONS preflight, and no-Origin requests', async () => {
    const app = createApp({
      corsOrigin: 'http://localhost:5173, http://localhost:5174',
    });

    const allowed5174 = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5174');
    assert.equal(allowed5174.status, 200);
    assert.equal(allowed5174.headers['access-control-allow-origin'], 'http://localhost:5174');

    const preflight = await request(app)
      .options('/api/auth/register')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST');
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers['access-control-allow-origin'], 'http://localhost:5173');

    const noOrigin = await request(app).get('/health');
    assert.equal(noOrigin.status, 200);
  });

  it('GET /api/unknown returns 404 JSON payload', async () => {
    const app = createApp();
    const response = await request(app).get('/api/unknown');

    assert.equal(response.status, 404);
    assert.equal(response.body.error, 'Not Found');
    assert.equal(response.body.path, '/api/unknown');
  });
});
