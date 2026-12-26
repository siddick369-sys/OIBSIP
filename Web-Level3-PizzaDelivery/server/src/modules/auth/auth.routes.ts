import { Router, type NextFunction, type Request, type Response } from 'express';
import { validateRequest } from '../../common/middleware/validateRequest';
import type { AppConfig } from '../../config/env';
import type { Logger } from '../../config/logger';
import {
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
} from './auth.cookies';
import {
  createAuthenticateMiddleware,
  requireActiveAccount,
  requirePermission,
  requireRole,
  requireVerifiedEmail,
} from './auth.middleware';
import type { AuthRepository } from './auth.repository';
import { createAuthService } from './auth.service';
import { toSafeUserDTO } from './auth.types';
import {
  changePasswordSchema,
  emailOnlySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from './auth.validators';
import type { JwtKeyPair } from './crypto/jwt';
import { requireCsrfToken } from './csrf.middleware';
import type { EmailService } from './email.service';
import { createAuthRateLimiters } from './rateLimit.middleware';

export interface AuthRouterDeps {
  repo: AuthRepository;
  keys: JwtKeyPair;
  config: AppConfig;
  logger: Logger;
  emailService: EmailService;
  disableRateLimit?: boolean;
}

const passThrough = (_req: Request, _res: Response, next: NextFunction) => next();

export function createAuthRouter(deps: AuthRouterDeps) {
  const router = Router();
  const service = createAuthService(deps);
  const authenticate = createAuthenticateMiddleware(deps);
  const limiters = deps.disableRateLimit
    ? {
        login: passThrough,
        register: passThrough,
        refresh: passThrough,
        forgotPassword: passThrough,
        resetPassword: passThrough,
        verifyEmail: passThrough,
      }
    : createAuthRateLimiters();

  // ---- PUBLIC ROUTES (explicitly declared) ----
  router.post(
    '/register',
    limiters.register,
    validateRequest({ body: registerSchema }),
    async (req, res, next) => {
      try {
        const result = await service.register(req.body);
        res.status(201).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/login',
    limiters.login,
    validateRequest({ body: loginSchema }),
    async (req, res, next) => {
      try {
        const bundle = await service.login({
          email: req.body.email,
          password: req.body.password,
          userAgent: req.header('user-agent') ?? null,
        });
        setAuthCookies(res, deps.config, bundle);
        res.status(200).json({
          success: true,
          user: bundle.user,
          sessionId: bundle.sessionId,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/refresh', limiters.refresh, requireCsrfToken, async (req, res, next) => {
    try {
      const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
      const bundle = await service.refresh(typeof rawRefresh === 'string' ? rawRefresh : undefined);
      setAuthCookies(res, deps.config, bundle);
      res.status(200).json({
        success: true,
        user: bundle.user,
        sessionId: bundle.sessionId,
      });
    } catch (err) {
      clearAuthCookies(res, deps.config);
      next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
      await service.logout(
        req.auth?.session.sessionId,
        typeof rawRefresh === 'string' ? rawRefresh : undefined,
      );
      clearAuthCookies(res, deps.config);
      res.status(200).json({ success: true, message: 'Logged out.' });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/verify-email',
    limiters.verifyEmail,
    validateRequest({ body: verifyEmailSchema }),
    async (req, res, next) => {
      try {
        const result = await service.verifyEmail(req.body.token);
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/resend-verification',
    limiters.verifyEmail,
    validateRequest({ body: emailOnlySchema }),
    async (req, res, next) => {
      try {
        const result = await service.resendVerification(req.body.email);
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/forgot-password',
    limiters.forgotPassword,
    validateRequest({ body: emailOnlySchema }),
    async (req, res, next) => {
      try {
        const result = await service.forgotPassword(req.body.email);
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/reset-password',
    limiters.resetPassword,
    validateRequest({ body: resetPasswordSchema }),
    async (req, res, next) => {
      try {
        const result = await service.resetPassword(req.body.token, req.body.newPassword);
        clearAuthCookies(res, deps.config);
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  // ---- PROTECTED ROUTES (per-request EdDSA + live DB user/session verification) ----
  router.get('/me', authenticate, requireActiveAccount, (req, res) => {
    res.status(200).json({
      success: true,
      user: toSafeUserDTO(req.auth!.user),
      sessionId: req.auth!.session.sessionId,
    });
  });

  router.post(
    '/logout-all',
    authenticate,
    requireActiveAccount,
    requireCsrfToken,
    async (req, res, next) => {
      try {
        const result = await service.logoutAll(req.auth!.user.id);
        clearAuthCookies(res, deps.config);
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/change-password',
    authenticate,
    requireActiveAccount,
    requireCsrfToken,
    validateRequest({ body: changePasswordSchema }),
    async (req, res, next) => {
      try {
        const result = await service.changePassword(
          req.auth!.user.id,
          req.body.currentPassword,
          req.body.newPassword,
        );
        clearAuthCookies(res, deps.config);
        res.status(200).json({ success: true, ...result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/sessions', authenticate, requireActiveAccount, async (req, res, next) => {
    try {
      const sessions = await service.listSessions(req.auth!.user.id);
      res.status(200).json({ success: true, sessions });
    } catch (err) {
      next(err);
    }
  });

  router.delete(
    '/sessions/:sessionId',
    authenticate,
    requireActiveAccount,
    requireCsrfToken,
    async (req, res, next) => {
      try {
        await service.revokeOwnSession(req.auth!.user.id, String(req.params.sessionId));
        res.status(200).json({ success: true, message: 'Session revoked.' });
      } catch (err) {
        next(err);
      }
    },
  );

  // Reference protected routes demonstrating RBAC & verified-email enforcement
  router.get(
    '/verified-check',
    authenticate,
    requireActiveAccount,
    requireVerifiedEmail,
    (req, res) => {
      res.status(200).json({ success: true, userId: req.auth!.user.id, emailVerified: true });
    },
  );

  router.get(
    '/admin-check',
    authenticate,
    requireActiveAccount,
    requireRole('admin'),
    requirePermission('admin:dashboard'),
    (req, res) => {
      res.status(200).json({ success: true, userId: req.auth!.user.id, role: req.auth!.user.role });
    },
  );

  return { router, authenticate };
}
