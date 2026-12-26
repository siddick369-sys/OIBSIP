export interface ApiError {
  status: number;
  message: string;
  code?: string;
  isNetworkError?: boolean;
  isTimeout?: boolean;
  isAborted?: boolean;
  isRetryable?: boolean;
  retryAfterSeconds?: number;
}

const DEFAULT_LOCAL_API_URL = 'http://localhost:5000/api/v1';
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const NO_REFRESH_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
]);

export function resolveApiUrl(rawUrl?: string): string {
  const candidate = (rawUrl ?? '').trim();
  const base = candidate.length > 0 ? candidate : DEFAULT_LOCAL_API_URL;
  return base.replace(/\/+$/, '');
}

export function buildRequestUrl(baseUrl: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

export const API_URL = resolveApiUrl(import.meta.env.VITE_API_URL);

const DEFAULT_TIMEOUT_MS = 45_000; // Accommodates Render Free Web Service cold starts

// Single-flight refresh coordinator prevents concurrent duplicate /auth/refresh calls.
let refreshInFlight: Promise<boolean> | null = null;

async function attemptTokenRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const headers = new Headers();
      const csrf = readCookie('sc_csrf');
      if (csrf) headers.set('X-CSRF-Token', csrf);

      const res = await fetch(buildRequestUrl(API_URL, '/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Centralized HTTP client for SLICECRAFT (/api/v1).
 * - Uses HttpOnly cookies (credentials: 'include'); NEVER stores tokens in localStorage.
 * - Attaches X-CSRF-Token from sc_csrf cookie on state-changing requests.
 * - Coordinates single-flight refresh on 401 without infinite retry loops.
 * - Handles 204 No Content, FormData, caller AbortSignal, JSON/non-JSON, and cold-start timeouts.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number; skipRefresh?: boolean } = {},
): Promise<T> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: callerSignal,
    headers: rawHeaders,
    skipRefresh = false,
    ...fetchOptions
  } = options;

  const method = (fetchOptions.method ?? 'GET').toUpperCase();
  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => controller.abort();

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const headers = new Headers(rawHeaders);
  const isFormData =
    typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (STATE_CHANGING_METHODS.has(method) && !headers.has('X-CSRF-Token')) {
    const csrf = readCookie('sc_csrf');
    if (csrf) headers.set('X-CSRF-Token', csrf);
  }

  const url = buildRequestUrl(API_URL, path);

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      method,
      signal: controller.signal,
      headers,
      credentials: 'include',
    });

    if (
      response.status === 401 &&
      !skipRefresh &&
      !NO_REFRESH_PATHS.has(path)
    ) {
      const refreshed = await attemptTokenRefresh();
      if (refreshed) {
        return apiRequest<T>(path, { ...options, skipRefresh: true });
      }
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.toLowerCase().includes('application/json');
    const rawText = await response.text();

    if (!response.ok) {
      let rawMessage = '';
      let code: string | undefined;
      if (rawText) {
        if (isJson) {
          try {
            const parsed = JSON.parse(rawText) as {
              message?: string;
              code?: string;
              error?: { message?: string; code?: string };
            };
            rawMessage = parsed.error?.message ?? parsed.message ?? '';
            code = parsed.error?.code ?? parsed.code;
          } catch {
            rawMessage = rawText;
          }
        } else {
          rawMessage = rawText;
        }
      }

      const retryAfterHeader = response.headers.get('retry-after');
      const parsedRetryAfter = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : NaN;
      const retryAfterSeconds =
        Number.isFinite(parsedRetryAfter) && parsedRetryAfter > 0 ? parsedRetryAfter : undefined;

      const safeMessage = normalizeHttpErrorMessage(
        response.status,
        rawMessage,
        retryAfterSeconds,
      );

      throw {
        status: response.status,
        message: safeMessage,
        code,
        retryAfterSeconds,
        isRetryable:
          (method === 'GET' || method === 'HEAD') &&
          (response.status === 429 || response.status === 503 || response.status === 504),
      } satisfies ApiError;
    }

    if (!rawText) {
      return undefined as T;
    }

    if (isJson) {
      return JSON.parse(rawText) as T;
    }

    return rawText as unknown as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      if (timedOut) {
        throw {
          status: 504,
          message:
            'Server took too long to respond (Render Free service may be waking up). Please retry.',
          code: 'COLD_START_TIMEOUT',
          isTimeout: true,
        } satisfies ApiError;
      }
      throw {
        status: 0,
        message: 'Request was cancelled by the caller.',
        code: 'REQUEST_ABORTED',
        isAborted: true,
      } satisfies ApiError;
    }

    if (typeof err === 'object' && err !== null && 'status' in err) {
      throw err;
    }

    throw {
      status: 0,
      message: 'Unable to connect to the server. Please check your internet connection and try again.',
      code: 'NETWORK_ERROR',
      isNetworkError: true,
      isRetryable: method === 'GET' || method === 'HEAD',
    } satisfies ApiError;
  } finally {
    globalThis.clearTimeout(timer);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}

const SENSITIVE_PATTERN =
  /(?:<!doctype|<html|<body|\bat\s+\S+\s*\(|ECONNREFUSED|ENOTFOUND|MongoServerError|MongooseError|[A-Za-z]:\\|\/(?:usr|var|home|app|srv)\/)/i;

function sanitizeMessage(raw: string): string {
  const cleaned = raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned || SENSITIVE_PATTERN.test(cleaned)) {
    return '';
  }
  return cleaned.slice(0, 220);
}

export function normalizeHttpErrorMessage(
  status: number,
  rawMessage: string,
  retryAfterSeconds?: number,
): string {
  const safe = sanitizeMessage(rawMessage);

  if (status === 400) {
    return safe || 'Invalid request. Please check your input and try again.';
  }
  if (status === 401) {
    return safe || 'Your session has expired. Please sign in again.';
  }
  if (status === 403) {
    return safe || 'You do not have permission to access this resource.';
  }
  if (status === 404) {
    return safe || 'The requested item or page could not be found.';
  }
  if (status === 429) {
    if (retryAfterSeconds) {
      return `Too many requests. Please wait ${retryAfterSeconds} seconds and try again.`;
    }
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (status === 503) {
    return 'Service is temporarily unavailable. Please try again in a moment.';
  }
  if (status === 504) {
    return 'The server took too long to respond. Please try again.';
  }
  if (status >= 500) {
    return 'Something went wrong on our end. Please try again in a moment.';
  }
  return safe || `Request failed (HTTP ${status}). Please try again.`;
}

export function isApiError(err: unknown): err is ApiError {
  return typeof err === 'object' && err !== null && 'status' in err && 'message' in err;
}

export function getFriendlyErrorMessage(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (isApiError(err)) {
    return err.message || fallback;
  }
  return fallback;
}
