import rateLimit from 'express-rate-limit';

export function createAuthRateLimiters() {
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
    login: rateLimit({ windowMs: 15 * 60 * 1000, max: 15, ...standardOpts }),
    register: rateLimit({ windowMs: 60 * 60 * 1000, max: 10, ...standardOpts }),
    refresh: rateLimit({ windowMs: 5 * 60 * 1000, max: 30, ...standardOpts }),
    forgotPassword: rateLimit({ windowMs: 15 * 60 * 1000, max: 10, ...standardOpts }),
    resetPassword: rateLimit({ windowMs: 15 * 60 * 1000, max: 10, ...standardOpts }),
    verifyEmail: rateLimit({ windowMs: 15 * 60 * 1000, max: 15, ...standardOpts }),
  };
}
