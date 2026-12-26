import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../../config/env';

export const ACCESS_COOKIE_NAME = 'sc_access';
export const REFRESH_COOKIE_NAME = 'sc_refresh';
export const CSRF_COOKIE_NAME = 'sc_csrf';

function baseCookieOptions(config: AppConfig): CookieOptions {
  const isProd = config.NODE_ENV === 'production';
  return {
    secure: isProd || config.COOKIE_SAMESITE === 'none',
    sameSite: config.COOKIE_SAMESITE,
    ...(config.COOKIE_DOMAIN ? { domain: config.COOKIE_DOMAIN } : {}),
  };
}

export function setAuthCookies(
  res: Response,
  config: AppConfig,
  tokens: {
    accessToken: string;
    accessMaxAgeSeconds: number;
    refreshToken: string;
    refreshMaxAgeSeconds: number;
    csrfToken: string;
  },
): void {
  const base = baseCookieOptions(config);

  res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
    ...base,
    httpOnly: true,
    path: '/',
    maxAge: tokens.accessMaxAgeSeconds * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    ...base,
    httpOnly: true,
    path: `${config.API_PREFIX}/auth`,
    maxAge: tokens.refreshMaxAgeSeconds * 1000,
  });

  res.cookie(CSRF_COOKIE_NAME, tokens.csrfToken, {
    ...base,
    httpOnly: false, // Readable by frontend JS for Double-Submit X-CSRF-Token header
    path: '/',
    maxAge: tokens.refreshMaxAgeSeconds * 1000,
  });
}

export function clearAuthCookies(res: Response, config: AppConfig): void {
  const base = baseCookieOptions(config);
  res.clearCookie(ACCESS_COOKIE_NAME, { ...base, httpOnly: true, path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...base,
    httpOnly: true,
    path: `${config.API_PREFIX}/auth`,
  });
  res.clearCookie(CSRF_COOKIE_NAME, { ...base, httpOnly: false, path: '/' });
}
