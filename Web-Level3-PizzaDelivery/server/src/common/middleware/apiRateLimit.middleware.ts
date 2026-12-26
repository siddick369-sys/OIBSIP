import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { Request, RequestHandler } from 'express';

const passThrough: RequestHandler = (_req, _res, next) => next();

/**
 * Keys authenticated requests by user ID, falling back to express-rate-limit's
 * IPv6-safe ipKeyGenerator(req.ip) when unauthenticated.
 */
function authenticatedKeyGenerator(req: Request): string {
  if (req.auth?.user.id) {
    return `user:${req.auth.user.id}`;
  }
  return req.ip ? ipKeyGenerator(req.ip) : 'unknown';
}

export interface ApiRateLimiters {
  catalogRead: RequestHandler;
  authenticatedRead: RequestHandler;
  orderQuote: RequestHandler;
  orderCreate: RequestHandler;
  adminWrite: RequestHandler;
}

/**
 * Creates API rate limiters using express-rate-limit's default in-memory store.
 * NOTE: The in-memory store is suitable for single-instance deployments only;
 * multi-instance or clustered production deployments require a shared store (e.g., Redis).
 */
export function createApiRateLimiters(disabled = false): ApiRateLimiters {
  if (disabled) {
    return {
      catalogRead: passThrough,
      authenticatedRead: passThrough,
      orderQuote: passThrough,
      orderCreate: passThrough,
      adminWrite: passThrough,
    };
  }

  const standardOpts = {
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please try again later.',
      },
    },
  };

  return {
    catalogRead: rateLimit({ windowMs: 60 * 1000, max: 120, ...standardOpts }),
    authenticatedRead: rateLimit({
      windowMs: 60 * 1000,
      max: 120,
      keyGenerator: authenticatedKeyGenerator,
      ...standardOpts,
    }),
    orderQuote: rateLimit({
      windowMs: 5 * 60 * 1000,
      max: 60,
      keyGenerator: authenticatedKeyGenerator,
      ...standardOpts,
    }),
    orderCreate: rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      keyGenerator: authenticatedKeyGenerator,
      ...standardOpts,
    }),
    adminWrite: rateLimit({
      windowMs: 5 * 60 * 1000,
      max: 60,
      keyGenerator: authenticatedKeyGenerator,
      ...standardOpts,
    }),
  };
}
