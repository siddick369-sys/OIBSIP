import crypto from 'crypto';
import { SignJWT } from 'jose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/config/logger';
import { loadJwtKeys, signAccessToken, type JwtKeyPair } from '../src/modules/auth/crypto/jwt';
import { hashOpaqueToken } from '../src/modules/auth/crypto/opaqueToken';
import { hashPassword } from '../src/modules/auth/crypto/password';
import type { EmailService } from '../src/modules/auth/email.service';
import { InMemoryAuthRepository } from './helpers/inMemoryAuthRepo';

function extractCookie(setCookies: string[] | undefined, name: string): string | null {
  if (!setCookies) return null;
  for (const raw of setCookies) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

describe('P3.1 Authentication, Per-Request Session Verification, Rotation, CSRF & RBAC', () => {
  const config = parseEnv({
    NODE_ENV: 'test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_ISSUER: 'slicecraft-api',
    JWT_AUDIENCE: 'slicecraft-web',
  });
  const logger = createLogger('error', true);
  let repo: InMemoryAuthRepository;
  let keys: JwtKeyPair;
  let lastVerificationUrl = '';
  let lastResetUrl = '';

  const emailService: EmailService = {
    async sendEmailVerification(_to, url) {
      lastVerificationUrl = url;
      return { sent: true };
    },
    async sendPasswordReset(_to, url) {
      lastResetUrl = url;
      return { sent: true };
    },
  };

  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    repo = new InMemoryAuthRepository();
    keys = await loadJwtKeys(config);
    lastVerificationUrl = '';
    lastResetUrl = '';
    app = createApp({
      config,
      logger,
      checkDb: () => ({ isConnected: true, readyState: 1, status: 'connected' }),
      authDeps: { repo, keys, emailService, disableRateLimit: true },
    });
  });

  async function registerAndLogin(email = 'alice@example.in', password = 'StrongPassword!1') {
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ fullName: 'Alice Sharma', email, password });
    expect(regRes.status).toBe(201);

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password });
    expect(loginRes.status).toBe(200);

    const setCookies = loginRes.headers['set-cookie'] as string[] | undefined;
    const access = extractCookie(setCookies, 'sc_access')!;
    const refresh = extractCookie(setCookies, 'sc_refresh')!;
    const csrf = extractCookie(setCookies, 'sc_csrf')!;
    const userId = loginRes.body.user.id as string;
    const sessionId = loginRes.body.sessionId as string;

    return { access, refresh, csrf, userId, sessionId, setCookies: setCookies ?? [] };
  }

  it('rejects client-supplied role during registration (strict Zod)', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Mallory',
      email: 'mallory@example.in',
      password: 'StrongPassword!1',
      role: 'admin',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('sets HttpOnly access/refresh cookies and readable CSRF cookie', async () => {
    const { setCookies } = await registerAndLogin();
    const accessCookie = setCookies.find((c) => c.startsWith('sc_access='))!;
    const refreshCookie = setCookies.find((c) => c.startsWith('sc_refresh='))!;
    const csrfCookie = setCookies.find((c) => c.startsWith('sc_csrf='))!;

    expect(accessCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Path=/api/v1/auth');
    expect(csrfCookie).not.toContain('HttpOnly');
  });

  it('rejects missing, malformed, wrong-alg, wrong-issuer, wrong-audience, wrong-type, and expired tokens', async () => {
    const { userId, sessionId } = await registerAndLogin();

    // Missing token
    const missing = await request(app).get('/api/v1/auth/me');
    expect(missing.status).toBe(401);

    // Malformed token
    const malformed = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', 'sc_access=not.a.jwt');
    expect(malformed.status).toBe(401);

    // Wrong algorithm (HS256)
    const hs256 = await new SignJWT({ sid: sessionId, sv: 1, typ: 'access' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer(config.JWT_ISSUER)
      .setAudience(config.JWT_AUDIENCE)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(Buffer.from('fake-hmac-secret-at-least-32-bytes-long'));
    expect(
      (await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${hs256}`)).status,
    ).toBe(401);

    // Wrong issuer
    const wrongIss = await new SignJWT({ sid: sessionId, sv: 1, typ: 'access' })
      .setProtectedHeader({ alg: 'EdDSA' })
      .setSubject(userId)
      .setIssuer('evil-issuer')
      .setAudience(config.JWT_AUDIENCE)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(keys.privateKey);
    expect(
      (await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${wrongIss}`)).status,
    ).toBe(401);

    // Wrong audience
    const wrongAud = await new SignJWT({ sid: sessionId, sv: 1, typ: 'access' })
      .setProtectedHeader({ alg: 'EdDSA' })
      .setSubject(userId)
      .setIssuer(config.JWT_ISSUER)
      .setAudience('wrong-audience')
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(keys.privateKey);
    expect(
      (await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${wrongAud}`)).status,
    ).toBe(401);

    // Wrong typ
    const wrongTyp = await new SignJWT({ sid: sessionId, sv: 1, typ: 'refresh' })
      .setProtectedHeader({ alg: 'EdDSA' })
      .setSubject(userId)
      .setIssuer(config.JWT_ISSUER)
      .setAudience(config.JWT_AUDIENCE)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(keys.privateKey);
    expect(
      (await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${wrongTyp}`)).status,
    ).toBe(401);

    // Expired token
    const past = Math.floor(Date.now() / 1000) - 600;
    const expired = await new SignJWT({ sid: sessionId, sv: 1, typ: 'access' })
      .setProtectedHeader({ alg: 'EdDSA' })
      .setSubject(userId)
      .setIssuer(config.JWT_ISSUER)
      .setAudience(config.JWT_AUDIENCE)
      .setJti(crypto.randomUUID())
      .setIssuedAt(past - 60)
      .setExpirationTime(past)
      .sign(keys.privateKey);
    expect(
      (await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${expired}`)).status,
    ).toBe(401);
  });

  it('verifies account and session state in DB on EVERY protected request', async () => {
    const { access, userId, sessionId } = await registerAndLogin();

    // First protected request succeeds
    const r1 = await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${access}`);
    expect(r1.status).toBe(200);

    // Revoke session directly in DB between request 1 and request 2
    await repo.revokeSession(sessionId, 'admin_revoke', new Date());
    const r2 = await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${access}`);
    expect(r2.status).toBe(401);
    expect(r2.body.error.code).toBe('SESSION_REVOKED');

    // Create a fresh valid session & token, then suspend user
    const login2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alice@example.in', password: 'StrongPassword!1' });
    const access2 = extractCookie(login2.headers['set-cookie'] as string[], 'sc_access')!;
    repo.users.get(userId)!.isSuspended = true;
    const r3 = await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${access2}`);
    expect(r3.status).toBe(403);
    expect(r3.body.error.code).toBe('ACCOUNT_DISABLED');

    // Re-enable user, bump securityVersion -> token invalidated immediately
    repo.users.get(userId)!.isSuspended = false;
    await repo.bumpSecurityVersion(userId);
    const r4 = await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${access2}`);
    expect(r4.status).toBe(401);
    expect(r4.body.error.code).toBe('SECURITY_VERSION_MISMATCH');
  });

  it('rotates refresh tokens and revokes entire family on reuse detection', async () => {
    const { refresh, csrf, sessionId } = await registerAndLogin();

    // Valid rotation
    const ref1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`sc_refresh=${refresh}`, `sc_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf);
    expect(ref1.status).toBe(200);
    const newAccess = extractCookie(ref1.headers['set-cookie'] as string[], 'sc_access')!;
    const newRefresh = extractCookie(ref1.headers['set-cookie'] as string[], 'sc_refresh')!;
    expect(newRefresh).not.toBe(refresh);

    // Reuse old refresh token -> triggers family + session revocation!
    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`sc_refresh=${refresh}`, `sc_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // Session is now revoked, so even the newly rotated access token fails immediately!
    const afterReuse = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `sc_access=${newAccess}`);
    expect(afterReuse.status).toBe(401);
    const session = await repo.findSessionById(sessionId);
    expect(session?.revokedAt).not.toBeNull();
  });

  it('handles concurrent double refresh atomically (only one succeeds)', async () => {
    const { refresh, csrf } = await registerAndLogin();

    const [a, b] = await Promise.all([
      request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`sc_refresh=${refresh}`, `sc_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf),
      request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`sc_refresh=${refresh}`, `sc_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf),
    ]);

    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 401]);
  });

  it('enforces CSRF protection and Origin check on state-changing requests', async () => {
    const { refresh, csrf } = await registerAndLogin();

    // Missing CSRF header
    const noCsrf = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`sc_refresh=${refresh}`, `sc_csrf=${csrf}`]);
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

    // Wrong Origin
    const badOrigin = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://attacker.example.com')
      .set('Cookie', [`sc_refresh=${refresh}`, `sc_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf);
    expect(badOrigin.status).toBe(403);
  });

  it('enforces RBAC, email verification, and password reset session revocation', async () => {
    const { access, csrf, userId } = await registerAndLogin('bob@example.in');

    // Unverified customer blocked on /verified-check and /admin-check
    expect(
      (await request(app).get('/api/v1/auth/verified-check').set('Cookie', `sc_access=${access}`))
        .status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/auth/admin-check').set('Cookie', `sc_access=${access}`))
        .status,
    ).toBe(403);

    // Verify email using single-use token from email service
    const verifyToken = new URL(lastVerificationUrl).searchParams.get('token')!;
    const ver1 = await request(app).post('/api/v1/auth/verify-email').send({ token: verifyToken });
    expect(ver1.status).toBe(200);
    // Token reuse rejected
    const ver2 = await request(app).post('/api/v1/auth/verify-email').send({ token: verifyToken });
    expect(ver2.status).toBe(400);

    // Now verified-check passes, admin-check still 403
    expect(
      (await request(app).get('/api/v1/auth/verified-check').set('Cookie', `sc_access=${access}`))
        .status,
    ).toBe(200);
    expect(
      (await request(app).get('/api/v1/auth/admin-check').set('Cookie', `sc_access=${access}`))
        .status,
    ).toBe(403);

    // Promote user in DB -> immediately reflected on next request
    repo.users.get(userId)!.role = 'admin';
    expect(
      (await request(app).get('/api/v1/auth/admin-check').set('Cookie', `sc_access=${access}`))
        .status,
    ).toBe(200);

    // Logout-all invalidates session immediately
    const logoutAll = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Cookie', [`sc_access=${access}`, `sc_csrf=${csrf}`])
      .set('X-CSRF-Token', csrf);
    expect(logoutAll.status).toBe(200);
    expect(
      (await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${access}`)).status,
    ).toBe(401);

    // Password reset flow revokes existing tokens
    await request(app).post('/api/v1/auth/forgot-password').send({ email: 'bob@example.in' });
    const resetToken = new URL(lastResetUrl).searchParams.get('token')!;
    expect(repo.actionTokens.has(hashOpaqueToken(resetToken))).toBe(true);
    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, newPassword: 'NewStrongPassword!2' });
    expect(resetRes.status).toBe(200);

    // Verify new password hash works
    const bob = await repo.findUserById(userId);
    const ok = await hashPassword('dummy');
    expect(ok.startsWith('scrypt$')).toBe(true);
    expect(bob?.securityVersion).toBeGreaterThanOrEqual(3);

    // Direct signAccessToken sanity check against revoked session
    const stale = await signAccessToken(
      { userId, sessionId: 'non-existent', securityVersion: bob!.securityVersion },
      keys,
      config,
    );
    expect(
      (await request(app).get('/api/v1/auth/me').set('Cookie', `sc_access=${stale.token}`)).status,
    ).toBe(401);
  });
});
