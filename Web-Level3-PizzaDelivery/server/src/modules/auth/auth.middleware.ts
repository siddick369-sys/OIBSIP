import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../common/errors/AppError';
import type { AppConfig } from '../../config/env';
import { ACCESS_COOKIE_NAME } from './auth.cookies';
import type { AuthRepository } from './auth.repository';
import {
  ROLE_PERMISSIONS,
  type Permission,
  type SessionEntity,
  type UserEntity,
  type UserRole,
} from './auth.types';
import { verifyAccessToken, type JwtKeyPair } from './crypto/jwt';

export interface AuthContext {
  user: UserEntity;
  session: SessionEntity;
  tokenId: string;
  permissions: readonly Permission[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Mandatory per-request authentication middleware.
 * Executes ALL 15 cryptographic + live DB account/session checks on EVERY protected request.
 * No caching is used so revocation, suspension, and permission changes take effect immediately.
 */
export function createAuthenticateMiddleware(deps: {
  repo: AuthRepository;
  keys: JwtKeyPair;
  config: AppConfig;
}) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      // 1. Extract access token from HttpOnly cookie
      const token: unknown = req.cookies?.[ACCESS_COOKIE_NAME];
      if (typeof token !== 'string' || token.trim().length === 0) {
        throw new AppError('Authentication required', 401, 'AUTH_TOKEN_MISSING');
      }

      // 2-10. Verify EdDSA signature, alg, exp, iat, iss, aud, typ='access', sub, sid, sv
      let payload;
      try {
        payload = await verifyAccessToken(token, deps.keys, deps.config);
      } catch {
        throw new AppError('Invalid or expired access token', 401, 'AUTH_TOKEN_INVALID');
      }

      // 11. Verify account still exists in database
      const user = await deps.repo.findUserById(payload.sub);
      if (!user) {
        throw new AppError('Account no longer exists', 401, 'USER_NOT_FOUND');
      }

      // 12. Verify account is active and not suspended
      if (!user.isActive || user.isSuspended) {
        throw new AppError('Account is disabled or suspended', 403, 'ACCOUNT_DISABLED');
      }

      // 13. Verify session still exists, belongs to user, is not revoked, and is not expired
      const now = new Date();
      const session = await deps.repo.findSessionById(payload.sid);
      if (!session || session.userId !== user.id) {
        throw new AppError('Session not found', 401, 'SESSION_NOT_FOUND');
      }
      if (session.revokedAt !== null) {
        throw new AppError('Session has been revoked', 401, 'SESSION_REVOKED');
      }
      if (
        session.idleExpiresAt.getTime() <= now.getTime() ||
        session.absoluteExpiresAt.getTime() <= now.getTime()
      ) {
        throw new AppError('Session has expired', 401, 'SESSION_EXPIRED');
      }

      // 14. Verify securityVersion matches current DB state
      if (payload.sv !== user.securityVersion) {
        throw new AppError('Session invalidated due to security update', 401, 'SECURITY_VERSION_MISMATCH');
      }

      // 15. Attach authoritative server-side user, session, and permissions
      req.auth = {
        user,
        session,
        tokenId: payload.jti,
        permissions: ROLE_PERMISSIONS[user.role],
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireActiveAccount(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new AppError('Authentication required', 401, 'AUTH_TOKEN_MISSING'));
    return;
  }
  if (!req.auth.user.isActive || req.auth.user.isSuspended) {
    next(new AppError('Account is disabled or suspended', 403, 'ACCOUNT_DISABLED'));
    return;
  }
  next();
}

export function requireVerifiedEmail(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new AppError('Authentication required', 401, 'AUTH_TOKEN_MISSING'));
    return;
  }
  if (!req.auth.user.isEmailVerified) {
    next(new AppError('Email verification is required for this action', 403, 'EMAIL_NOT_VERIFIED'));
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError('Authentication required', 401, 'AUTH_TOKEN_MISSING'));
      return;
    }
    if (!allowedRoles.includes(req.auth.user.role)) {
      next(new AppError('Insufficient role permissions', 403, 'FORBIDDEN_ROLE'));
      return;
    }
    next();
  };
}

export function requirePermission(...requiredPermissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError('Authentication required', 401, 'AUTH_TOKEN_MISSING'));
      return;
    }
    const missing = requiredPermissions.filter((p) => !req.auth!.permissions.includes(p));
    if (missing.length > 0) {
      next(new AppError('Insufficient permissions', 403, 'FORBIDDEN_PERMISSION'));
      return;
    }
    next();
  };
}
