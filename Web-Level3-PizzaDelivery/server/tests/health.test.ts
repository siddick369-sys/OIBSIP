import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/config/logger';

const testConfig = parseEnv({ NODE_ENV: 'test' });
const silentLogger = createLogger('error', true);

describe('Health Endpoints (Integration with mocked DB state)', () => {
  it('GET /health/live returns 200 even when MongoDB is disconnected', async () => {
    const app = createApp({
      config: testConfig,
      logger: silentLogger,
      checkDb: () => ({ isConnected: false, readyState: 0, status: 'disconnected' }),
    });

    const res = await request(app).get('/health/live');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('alive');
    expect(res.body.service).toBe('slicecraft-api');
  });

  it('GET /health/ready and GET /health return 503 when MongoDB is disconnected', async () => {
    const app = createApp({
      config: testConfig,
      logger: silentLogger,
      checkDb: () => ({ isConnected: false, readyState: 0, status: 'disconnected' }),
    });

    const readyRes = await request(app).get('/health/ready');
    expect(readyRes.status).toBe(503);
    expect(readyRes.body.status).toBe('not_ready');
    expect(readyRes.body.checks.database).toBe('disconnected');

    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(503);
    expect(healthRes.body.status).toBe('degraded');
    expect(JSON.stringify(healthRes.body)).not.toContain('mongodb');
  });

  it('GET /health/ready and GET /health return 200 when MongoDB is connected', async () => {
    const app = createApp({
      config: testConfig,
      logger: silentLogger,
      checkDb: () => ({ isConnected: true, readyState: 1, status: 'connected' }),
    });

    const readyRes = await request(app).get('/health/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.status).toBe('ready');

    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');
    expect(healthRes.body.checks.database).toBe('connected');
  });
});
