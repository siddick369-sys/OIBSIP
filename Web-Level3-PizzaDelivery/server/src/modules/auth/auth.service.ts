import crypto from 'crypto';
import { AppError } from '../../common/errors/AppError';
import type { AppConfig } from '../../config/env';
import type { Logger } from '../../config/logger';
import type { AuthRepository } from './auth.repository';
import { toSafeUserDTO, type SafeUserDTO } from './auth.types';
import { signAccessToken, type JwtKeyPair } from './crypto/jwt';
import {
  constantTimeEquals,
  generateOpaqueToken,
  hashOpaqueToken,
} from './crypto/opaqueToken';
import { hashPassword, verifyPassword } from './crypto/password';
import type { EmailService } from './email.service';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_HOUR = 60 * 60 * 1000;

export interface IssuedTokenBundle {
  user: SafeUserDTO;
  sessionId: string;
  accessToken: string;
  accessMaxAgeSeconds: number;
  refreshToken: string;
  refreshMaxAgeSeconds: number;
  csrfToken: string;
}

export interface AuthServiceDeps {
  repo: AuthRepository;
  keys: JwtKeyPair;
  config: AppConfig;
  logger: Logger;
  emailService: EmailService;
}

export function createAuthService({
  repo,
  keys,
  config,
  logger,
  emailService,
}: AuthServiceDeps) {
  const issueSessionAndTokens = async (
    userId: string,
    securityVersion: number,
    userAgent: string | null,
    existingUser?: SafeUserDTO,
  ): Promise<{ bundle: IssuedTokenBundle }> => {
    const now = new Date();
    const sessionId = crypto.randomUUID();
    const familyId = crypto.randomUUID();
    const refreshToken = generateOpaqueToken(32);
    const refreshHash = hashOpaqueToken(refreshToken);
    const csrfToken = generateOpaqueToken(24);

    const idleExpiresAt = new Date(now.getTime() + config.REFRESH_IDLE_TTL_DAYS * MS_PER_DAY);
    const absoluteExpiresAt = new Date(
      now.getTime() + config.REFRESH_ABSOLUTE_TTL_DAYS * MS_PER_DAY,
    );

    await repo.createSession({
      sessionId,
      userId,
      refreshTokenFamilyId: familyId,
      currentRefreshTokenHash: refreshHash,
      lastUsedAt: now,
      idleExpiresAt,
      absoluteExpiresAt,
      revokedAt: null,
      revokeReason: null,
      userAgent: userAgent ? userAgent.slice(0, 256) : null,
    });

    await repo.createRefreshToken({
      tokenHash: refreshHash,
      familyId,
      sessionId,
      userId,
      issuedAt: now,
      expiresAt: absoluteExpiresAt,
      consumedAt: null,
      revokedAt: null,
      replacedBy: null,
    });

    const access = await signAccessToken({ userId, sessionId, securityVersion }, keys, config);
    const userDto = existingUser;
    if (!userDto) {
      const loaded = await repo.findUserById(userId);
      if (!loaded) throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      return {
        bundle: {
          user: toSafeUserDTO(loaded),
          sessionId,
          accessToken: access.token,
          accessMaxAgeSeconds: access.expiresInSeconds,
          refreshToken,
          refreshMaxAgeSeconds: config.REFRESH_ABSOLUTE_TTL_DAYS * 86400,
          csrfToken,
        },
      };
    }

    return {
      bundle: {
        user: userDto,
        sessionId,
        accessToken: access.token,
        accessMaxAgeSeconds: access.expiresInSeconds,
        refreshToken,
        refreshMaxAgeSeconds: config.REFRESH_ABSOLUTE_TTL_DAYS * 86400,
        csrfToken,
      },
    };
  };

  const register = async (input: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<{ message: string; emailDelivery: { sent: boolean; reason?: string } }> => {
    const email = input.email.toLowerCase().trim();
    const existing = await repo.findUserByEmail(email);

    // Generic response to prevent account enumeration
    const genericMessage =
      'If this email can be registered, a verification link will be sent shortly.';

    if (existing) {
      logger.info('Register attempt for existing email (generic response returned)');
      return { message: genericMessage, emailDelivery: { sent: false, reason: 'SKIPPED' } };
    }

    const passwordHash = await hashPassword(input.password);
    // Role is ALWAYS forced server-side to 'customer' (never accepted from client input)
    const user = await repo.createUser({
      email,
      fullName: input.fullName.trim(),
      passwordHash,
      role: 'customer',
      isEmailVerified: false,
      isActive: true,
      isSuspended: false,
      passwordChangedAt: null,
      securityVersion: 1,
    });

    const rawToken = generateOpaqueToken(32);
    await repo.createActionToken({
      tokenHash: hashOpaqueToken(rawToken),
      userId: user.id,
      purpose: 'email_verification',
      expiresAt: new Date(Date.now() + 24 * MS_PER_HOUR),
      consumedAt: null,
      createdAt: new Date(),
    });

    const verifyUrl = `${config.CLIENT_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
    const emailDelivery = await emailService.sendEmailVerification(email, verifyUrl);

    return { message: genericMessage, emailDelivery };
  };

  const login = async (input: {
    email: string;
    password: string;
    userAgent: string | null;
  }): Promise<IssuedTokenBundle> => {
    const email = input.email.toLowerCase().trim();
    const user = await repo.findUserByEmail(email);
    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.isActive || user.isSuspended) {
      throw new AppError('Account is disabled or suspended', 403, 'ACCOUNT_DISABLED');
    }

    const { bundle } = await issueSessionAndTokens(
      user.id,
      user.securityVersion,
      input.userAgent,
      toSafeUserDTO(user),
    );
    logger.info('User logged in', { userId: user.id, sessionId: bundle.sessionId });
    return bundle;
  };

  const refresh = async (rawRefreshToken: string | undefined): Promise<IssuedTokenBundle> => {
    if (!rawRefreshToken) {
      throw new AppError('Refresh token missing', 401, 'REFRESH_TOKEN_MISSING');
    }

    const now = new Date();
    const tokenHash = hashOpaqueToken(rawRefreshToken);
    const existingRecord = await repo.findRefreshTokenByHash(tokenHash);

    if (!existingRecord) {
      throw new AppError('Invalid refresh token', 401, 'REFRESH_TOKEN_INVALID');
    }

    // Reuse detection: if token was already consumed, compromise is assumed -> revoke whole family & session!
    if (existingRecord.consumedAt !== null) {
      await repo.revokeRefreshTokenFamily(existingRecord.familyId, now);
      await repo.revokeSession(existingRecord.sessionId, 'refresh_token_reuse_detected', now);
      logger.warn('SECURITY: Refresh token reuse detected; family and session revoked', {
        userId: existingRecord.userId,
        sessionId: existingRecord.sessionId,
        familyId: existingRecord.familyId,
      });
      throw new AppError(
        'Refresh token reuse detected. Session revoked; please sign in again.',
        401,
        'REFRESH_TOKEN_REUSED',
      );
    }

    if (existingRecord.revokedAt !== null) {
      throw new AppError('Refresh token has been revoked', 401, 'REFRESH_TOKEN_REVOKED');
    }

    if (existingRecord.expiresAt.getTime() <= now.getTime()) {
      throw new AppError('Refresh token expired', 401, 'REFRESH_TOKEN_EXPIRED');
    }

    const session = await repo.findSessionById(existingRecord.sessionId);
    if (!session || session.revokedAt !== null) {
      throw new AppError('Session is no longer active', 401, 'SESSION_REVOKED');
    }

    if (
      session.idleExpiresAt.getTime() <= now.getTime() ||
      session.absoluteExpiresAt.getTime() <= now.getTime()
    ) {
      await repo.revokeSession(session.sessionId, 'session_expired', now);
      await repo.revokeRefreshTokenFamily(session.refreshTokenFamilyId, now);
      throw new AppError('Session expired', 401, 'SESSION_EXPIRED');
    }

    if (!constantTimeEquals(session.currentRefreshTokenHash, tokenHash)) {
      await repo.revokeRefreshTokenFamily(session.refreshTokenFamilyId, now);
      await repo.revokeSession(session.sessionId, 'refresh_hash_mismatch', now);
      throw new AppError('Refresh token mismatch', 401, 'REFRESH_TOKEN_REUSED');
    }

    const user = await repo.findUserById(session.userId);
    if (!user || !user.isActive || user.isSuspended) {
      await repo.revokeSession(session.sessionId, 'account_disabled', now);
      await repo.revokeRefreshTokenFamily(session.refreshTokenFamilyId, now);
      throw new AppError('Account is disabled or unavailable', 403, 'ACCOUNT_DISABLED');
    }

    const newRefreshToken = generateOpaqueToken(32);
    const newRefreshHash = hashOpaqueToken(newRefreshToken);
    const csrfToken = generateOpaqueToken(24);

    // Atomic single-use consumption: two concurrent refreshes cannot both succeed.
    const consumed = await repo.consumeRefreshTokenAtomically(tokenHash, newRefreshHash, now);
    if (!consumed) {
      // Another concurrent request already consumed it -> treat as reuse/conflict and revoke family!
      await repo.revokeRefreshTokenFamily(existingRecord.familyId, now);
      await repo.revokeSession(existingRecord.sessionId, 'concurrent_refresh_reuse', now);
      logger.warn('SECURITY: Concurrent refresh token reuse blocked; family revoked', {
        userId: existingRecord.userId,
        sessionId: existingRecord.sessionId,
      });
      throw new AppError(
        'Refresh token already used. Session revoked; please sign in again.',
        401,
        'REFRESH_TOKEN_REUSED',
      );
    }

    await repo.createRefreshToken({
      tokenHash: newRefreshHash,
      familyId: session.refreshTokenFamilyId,
      sessionId: session.sessionId,
      userId: user.id,
      issuedAt: now,
      expiresAt: session.absoluteExpiresAt,
      consumedAt: null,
      revokedAt: null,
      replacedBy: null,
    });

    const nextIdle = new Date(
      Math.min(
        now.getTime() + config.REFRESH_IDLE_TTL_DAYS * MS_PER_DAY,
        session.absoluteExpiresAt.getTime(),
      ),
    );
    await repo.updateSessionOnRefresh(session.sessionId, newRefreshHash, now, nextIdle);

    const access = await signAccessToken(
      { userId: user.id, sessionId: session.sessionId, securityVersion: user.securityVersion },
      keys,
      config,
    );

    const remainingSeconds = Math.max(
      1,
      Math.floor((session.absoluteExpiresAt.getTime() - now.getTime()) / 1000),
    );

    return {
      user: toSafeUserDTO(user),
      sessionId: session.sessionId,
      accessToken: access.token,
      accessMaxAgeSeconds: access.expiresInSeconds,
      refreshToken: newRefreshToken,
      refreshMaxAgeSeconds: remainingSeconds,
      csrfToken,
    };
  };

  const logout = async (sessionId?: string, rawRefreshToken?: string): Promise<void> => {
    const now = new Date();
    let targetSessionId = sessionId;

    if (!targetSessionId && rawRefreshToken) {
      const rec = await repo.findRefreshTokenByHash(hashOpaqueToken(rawRefreshToken));
      if (rec) targetSessionId = rec.sessionId;
    }

    if (!targetSessionId) return; // Idempotent logout

    const session = await repo.findSessionById(targetSessionId);
    if (!session) return;

    await repo.revokeSession(session.sessionId, 'user_logout', now);
    await repo.revokeRefreshTokenFamily(session.refreshTokenFamilyId, now);
    logger.info('Session logged out', { sessionId: session.sessionId });
  };

  const logoutAll = async (userId: string): Promise<{ revokedCount: number }> => {
    const now = new Date();
    const revokedCount = await repo.withTransaction(async (txRepo) => {
      const count = await txRepo.revokeAllSessionsForUser(userId, 'logout_all', now);
      await txRepo.revokeAllRefreshTokensForUser(userId, now);
      await txRepo.bumpSecurityVersion(userId);
      return count;
    });
    logger.info('All sessions revoked for user', { userId, revokedCount });
    return { revokedCount };
  };

  const listSessions = async (userId: string) => {
    const now = new Date();
    const sessions = await repo.listActiveSessionsByUser(userId, now);
    return sessions.map((s) => ({
      sessionId: s.sessionId,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      idleExpiresAt: s.idleExpiresAt,
      absoluteExpiresAt: s.absoluteExpiresAt,
      userAgent: s.userAgent,
    }));
  };

  const revokeOwnSession = async (userId: string, sessionId: string): Promise<void> => {
    const session = await repo.findSessionById(sessionId);
    if (!session || session.userId !== userId) {
      throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
    }
    const now = new Date();
    await repo.revokeSession(session.sessionId, 'user_revoked_session', now);
    await repo.revokeRefreshTokenFamily(session.refreshTokenFamilyId, now);
  };

  const verifyEmail = async (rawToken: string): Promise<{ verified: boolean }> => {
    const now = new Date();
    const consumed = await repo.consumeActionTokenAtomically(
      hashOpaqueToken(rawToken),
      'email_verification',
      now,
    );
    if (!consumed) {
      throw new AppError('Verification token is invalid or expired', 400, 'TOKEN_INVALID');
    }
    await repo.markEmailVerified(consumed.userId);
    return { verified: true };
  };

  const resendVerification = async (email: string): Promise<{ message: string }> => {
    const normalized = email.toLowerCase().trim();
    const user = await repo.findUserByEmail(normalized);
    if (user && !user.isEmailVerified && user.isActive && !user.isSuspended) {
      const now = new Date();
      await repo.invalidateActionTokensForUser(user.id, 'email_verification', now);
      const rawToken = generateOpaqueToken(32);
      await repo.createActionToken({
        tokenHash: hashOpaqueToken(rawToken),
        userId: user.id,
        purpose: 'email_verification',
        expiresAt: new Date(now.getTime() + 24 * MS_PER_HOUR),
        consumedAt: null,
        createdAt: now,
      });
      const verifyUrl = `${config.CLIENT_URL}/verify-email?token=${encodeURIComponent(rawToken)}`;
      await emailService.sendEmailVerification(normalized, verifyUrl);
    }
    return { message: 'If the account exists and is unverified, a verification link was sent.' };
  };

  const forgotPassword = async (email: string): Promise<{ message: string }> => {
    const normalized = email.toLowerCase().trim();
    const user = await repo.findUserByEmail(normalized);
    if (user && user.isActive && !user.isSuspended) {
      const now = new Date();
      await repo.invalidateActionTokensForUser(user.id, 'password_reset', now);
      const rawToken = generateOpaqueToken(32);
      await repo.createActionToken({
        tokenHash: hashOpaqueToken(rawToken),
        userId: user.id,
        purpose: 'password_reset',
        expiresAt: new Date(now.getTime() + MS_PER_HOUR),
        consumedAt: null,
        createdAt: now,
      });
      const resetUrl = `${config.CLIENT_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
      await emailService.sendPasswordReset(normalized, resetUrl);
    }
    return {
      message: 'If an account matches this email, password reset instructions have been sent.',
    };
  };

  const resetPassword = async (rawToken: string, newPassword: string): Promise<{ message: string }> => {
    const now = new Date();
    const consumed = await repo.consumeActionTokenAtomically(
      hashOpaqueToken(rawToken),
      'password_reset',
      now,
    );
    if (!consumed) {
      throw new AppError('Reset token is invalid or expired', 400, 'TOKEN_INVALID');
    }
    const newHash = await hashPassword(newPassword);
    await repo.withTransaction(async (txRepo) => {
      await txRepo.updatePasswordAndBumpSecurityVersion(consumed.userId, newHash);
      await txRepo.revokeAllSessionsForUser(consumed.userId, 'password_reset', now);
      await txRepo.revokeAllRefreshTokensForUser(consumed.userId, now);
    });
    return { message: 'Password updated. All existing sessions have been revoked.' };
  };

  const changePassword = async (
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ message: string }> => {
    const user = await repo.findUserById(userId);
    if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
    }
    const now = new Date();
    const newHash = await hashPassword(newPassword);
    await repo.withTransaction(async (txRepo) => {
      await txRepo.updatePasswordAndBumpSecurityVersion(user.id, newHash);
      await txRepo.revokeAllSessionsForUser(user.id, 'password_changed', now);
      await txRepo.revokeAllRefreshTokensForUser(user.id, now);
    });
    return { message: 'Password changed. Please sign in again on all devices.' };
  };

  return {
    register,
    login,
    refresh,
    logout,
    logoutAll,
    listSessions,
    revokeOwnSession,
    verifyEmail,
    resendVerification,
    forgotPassword,
    resetPassword,
    changePassword,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
