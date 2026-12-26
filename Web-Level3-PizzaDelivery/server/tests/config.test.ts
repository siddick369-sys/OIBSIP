import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env';

describe('Environment Configuration (Unit)', () => {
  it('parses valid production configuration and normalizes API_PREFIX', () => {
    const cfg = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      API_PREFIX: 'api/v1/',
      LOG_LEVEL: 'info',
      CLIENT_URL: 'https://slicecraft.vercel.app',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/slicecraft',
      JWT_PRIVATE_KEY: 'test-private-pem-placeholder',
      JWT_PUBLIC_KEY: 'test-public-pem-placeholder',
    });

    expect(cfg.NODE_ENV).toBe('production');
    expect(cfg.PORT).toBe(8080);
    expect(cfg.API_PREFIX).toBe('/api/v1');
    expect(cfg.CLIENT_URL).toBe('https://slicecraft.vercel.app');
  });

  it('rejects missing CLIENT_URL in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/slicecraft',
      }),
    ).toThrow(/CLIENT_URL/);
  });

  it('rejects missing MONGODB_URI in development', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        CLIENT_URL: 'http://localhost:5173',
      }),
    ).toThrow(/MONGODB_URI/);
  });

  it('rejects non-mongodb URI in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        CLIENT_URL: 'https://slicecraft.vercel.app',
        MONGODB_URI: 'https://not-mongo.example.com',
      }),
    ).toThrow(/MONGODB_URI/);
  });

  it('rejects missing JWT keys in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        CLIENT_URL: 'https://slicecraft.vercel.app',
        MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/slicecraft',
      }),
    ).toThrow(/JWT_PRIVATE_KEY/);
  });

  it('provides safe defaults in test mode', () => {
    const cfg = parseEnv({ NODE_ENV: 'test' });
    expect(cfg.NODE_ENV).toBe('test');
    expect(cfg.API_PREFIX).toBe('/api/v1');
    expect(cfg.CLIENT_URL).toBe('http://localhost:5173');
  });

  it('accepts rzp_test_ key and rejects rzp_live_ key', () => {
    const testCfg = parseEnv({
      NODE_ENV: 'test',
      RAZORPAY_KEY_ID: 'rzp_test_1234567890abcdef',
    });
    expect(testCfg.RAZORPAY_KEY_ID).toBe('rzp_test_1234567890abcdef');

    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        RAZORPAY_KEY_ID: 'rzp_live_1234567890abcdef',
      }),
    ).toThrow(/RAZORPAY_KEY_ID/);
  });
});
