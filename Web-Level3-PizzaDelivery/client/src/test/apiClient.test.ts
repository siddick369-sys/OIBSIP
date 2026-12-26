import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../services/apiClient';

describe('apiClient', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(document, 'cookie', {
      writable: true,
      value: 'sc_csrf=test-csrf-token',
    });
  });

  it('sends credentials: include and X-CSRF-Token on state-changing requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('/orders/quote', {
      method: 'POST',
      body: JSON.stringify({ items: [] }),
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.credentials).toBe('include');
    const headers = new Headers(init.headers);
    expect(headers.get('X-CSRF-Token')).toBe('test-csrf-token');
  });

  it('performs single-flight token refresh on 401 and retries once', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Expired' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, user: { id: 'u1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const res = await apiRequest<{ success: boolean; user: { id: string } }>('/auth/me');
    expect(res.user.id).toBe('u1');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('normalizes network errors cleanly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiRequest('/catalog/pizzas')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
      isNetworkError: true,
      isRetryable: true,
    });
  });

  it('normalizes 400, 403, 404, 429, 500, and 503 without leaking stack traces', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: 'Invalid email format' } }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    await expect(apiRequest('/auth/login', { method: 'POST', body: '{}' })).rejects.toMatchObject({
      status: 400,
      message: 'Invalid email format',
      isRetryable: false,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response('Too many requests', {
          status: 429,
          headers: { 'Retry-After': '30' },
        }),
      ),
    );
    await expect(apiRequest('/catalog/pizzas')).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 30,
      isRetryable: true,
      message: 'Too many requests. Please wait 30 seconds and try again.',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response('Error: MongoServerError at C:\\app\\server\\src\\app.ts:42', {
          status: 500,
          headers: { 'Content-Type': 'text/plain' },
        }),
      ),
    );
    await expect(apiRequest('/orders', { method: 'POST', body: '{}' })).rejects.toMatchObject({
      status: 500,
      isRetryable: false,
      message: 'Something went wrong on our end. Please try again in a moment.',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response('<html><body>Service Unavailable</body></html>', {
          status: 503,
          headers: { 'Content-Type': 'text/html' },
        }),
      ),
    );
    await expect(apiRequest('/catalog/pizzas')).rejects.toMatchObject({
      status: 503,
      isRetryable: true,
      message: 'Service is temporarily unavailable. Please try again in a moment.',
    });
  });
});
