import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app';
import { validateRequest } from '../src/common/middleware/validateRequest';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/config/logger';

const prodConfig = parseEnv({
  NODE_ENV: 'production',
  CLIENT_URL: 'https://slicecraft.vercel.app',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/slicecraft',
  JWT_PRIVATE_KEY: 'test-private-pem-placeholder',
  JWT_PUBLIC_KEY: 'test-public-pem-placeholder',
});

const silentLogger = createLogger('error', true);

describe('Security, CORS, Validation & Error Handling (Integration)', () => {
  const app = createApp({
    config: prodConfig,
    logger: silentLogger,
    checkDb: () => ({ isConnected: true, readyState: 1, status: 'connected' }),
    configureExtraRoutes: (expressApp) => {
      expressApp.post(
        '/api/v1/_test-validate',
        validateRequest({ body: z.object({ name: z.string().min(2) }) }),
        (req, res) => {
          res.status(200).json({ ok: true, name: req.body.name });
        },
      );
      expressApp.get('/api/v1/_test-crash', () => {
        throw new Error('Sensitive internal failure details');
      });
    },
  });

  it('sets Helmet security headers, X-Request-Id, and disables X-Powered-By', async () => {
    const res = await request(app).get('/api/v1');
    expect(res.status).toBe(200);
    expect(res.body.version).toBe('v1');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows configured CLIENT_URL via CORS and rejects unauthorized origins', async () => {
    const allowed = await request(app)
      .get('/api/v1')
      .set('Origin', 'https://slicecraft.vercel.app');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://slicecraft.vercel.app',
    );

    const denied = await request(app)
      .get('/api/v1')
      .set('Origin', 'https://unauthorized.example.com');
    expect(denied.status).toBe(403);
    expect(denied.body.success).toBe(false);
    expect(denied.body.error.code).toBe('CORS_FORBIDDEN');
  });

  it('returns normalized 404 JSON on unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.requestId).toBeTruthy();
  });

  it('returns 400 VALIDATION_ERROR for invalid Zod-validated payloads', async () => {
    const res = await request(app)
      .post('/api/v1/_test-validate')
      .send({ name: '' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('hides internal error messages and stack traces in production', async () => {
    const res = await request(app).get('/api/v1/_test-crash');
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(res.body.error.message).toBe('An unexpected internal error occurred.');
    expect(JSON.stringify(res.body)).not.toContain('Sensitive internal failure');
  });
});
