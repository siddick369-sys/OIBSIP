import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../common/errors/AppError';
import type { AppConfig } from '../../config/env';
import { CSRF_COOKIE_NAME } from './auth.cookies';
import { constantTimeEquals } from './crypto/opaqueToken';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Origin check for state-changing requests.
 * Rejects cross-origin requests whose Origin (or Referer origin) does not match CLIENT_URL.
 */
export function createOriginCheckMiddleware(config: AppConfig) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!STATE_CHANGING_METHODS.has(req.method)) {
      next();
      return;
    }

    const origin = req.header('origin');
    if (origin && origin !== config.CLIENT_URL) {
      next(new AppError('Origin not allowed for state-changing request', 403, 'CSRF_ORIGIN_INVALID'));
      return;
    }

    const referer = req.header('referer');
    if (!origin && referer) {
      try {
        const refOrigin = new URL(referer).origin;
        if (refOrigin !== config.CLIENT_URL) {
          next(
            new AppError('Referer origin not allowed for state-changing request', 403, 'CSRF_ORIGIN_INVALID'),
          );
          return;
        }
      } catch {
        next(new AppError('Malformed Referer header', 403, 'CSRF_ORIGIN_INVALID'));
        return;
      }
    }

    next();
  };
}

/**
 * Double-submit CSRF cookie check for authenticated state-changing endpoints.
 * Requires matching sc_csrf cookie and X-CSRF-Token header compared in constant time.
 */
export function requireCsrfToken(req: Request, _res: Response, next: NextFunction): void {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    next();
    return;
  }

  const cookieToken: unknown = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.header('x-csrf-token');

  if (
    typeof cookieToken !== 'string' ||
    cookieToken.length === 0 ||
    typeof headerToken !== 'string' ||
    headerToken.length === 0 ||
    !constantTimeEquals(cookieToken, headerToken)
  ) {
    next(new AppError('Invalid or missing CSRF token', 403, 'CSRF_TOKEN_INVALID'));
    return;
  }

  next();
}
