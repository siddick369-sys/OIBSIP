import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/config/logger';
import { loadJwtKeys } from '../src/modules/auth/crypto/jwt';
import { createEmailService } from '../src/modules/auth/email.service';
import { InMemoryAuthRepository } from './helpers/inMemoryAuthRepo';

describe('P3.1.1 Closure: Transaction Rollback, Rate Limiting, Expiration & Email Readiness', () => {
  const config = parseEnv({
    NODE_ENV: 'test',
    CLIENT_URL: 'http://localhost:5173',
    EMAIL_API_PROVIDER: 'none',
  });
  const logger = createLogger('error', true);

  it('rolls back all multi-document changes when an intermediate transaction step fails', async () => {
    const repo = new InMemoryAuthRepository();
    const user = await repo.createUser({
      email: 'tx@example.in',
      fullName: 'Tx User',
      passwordHash: 'scrypt$00$00',
      role: 'customer',
      isEmailVerified: true,
      isActive: true,
      isSuspended: false,
      passwordChangedAt: null,
      securityVersion: 1,
    });
    await repo.createSession({
      sessionId: 'sess-tx-1',
      userId: user.id,
      refreshTokenFamilyId: 'fam-tx-1',
      currentRefreshTokenHash: 'hash-1',
      lastUsedAt: new Date(),
      idleExpiresAt: new Date(Date.now() + 60_000),
      absoluteExpiresAt: new Date(Date.now() + 120_000),
      revokedAt: null,
      revokeReason: null,
      userAgent: null,
    });

    await expect(
      repo.withTransaction(async (txRepo) => {
        await txRepo.revokeAllSessionsForUser(user.id, 'logout_all', new Date());
        throw new Error('Simulated intermediate DB write failure');
      }),
    ).rejects.toThrow('Simulated intermediate DB write failure');

    // Session must remain unrevoked after rollback
    const after = await repo.findSessionById('sess-tx-1');
    expect(after?.revokedAt).toBeNull();
  });

  it('returns EMAIL_PROVIDER_NOT_CONFIGURED without faking delivery when provider is none', async () => {
    const emailService = createEmailService(config, logger);
    const res = await emailService.sendEmailVerification(
      'user@example.in',
      'http://localhost:5173/verify-email?token=secret-token',
    );
    expect(res.sent).toBe(false);
    expect(res.reason).toBe('EMAIL_PROVIDER_NOT_CONFIGURED');
  });

  it('enforces 429 RATE_LIMITED on repeated login attempts', async () => {
    const repo = new InMemoryAuthRepository();
    const keys = await loadJwtKeys(config);
    const emailService = createEmailService(config, logger);
    const app = createApp({
      config,
      logger,
      checkDb: () => ({ isConnected: true, readyState: 1, status: 'connected' }),
      authDeps: { repo, keys, emailService, disableRateLimit: false },
    });

    let lastStatus = 0;
    for (let i = 0; i < 16; i++) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'nobody@example.in', password: 'WrongPassword1!' });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
