import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/config/logger';
import { createEmailService, type ResendEmailClientLike } from '../src/modules/auth/email.service';

describe('Resend Email Service Integration (Mocked SDK)', () => {
  const logger = createLogger('error', true);

  function makeConfig(overrides: Record<string, string | undefined> = {}) {
    return parseEnv({
      NODE_ENV: 'test',
      CLIENT_URL: 'http://localhost:5173',
      EMAIL_API_PROVIDER: 'resend',
      EMAIL_API_KEY: 're_test_mock_key_never_real',
      EMAIL_FROM: 'onboarding@resend.dev',
      ...overrides,
    });
  }

  it('preserves none provider behavior without sending', async () => {
    const svc = createEmailService(
      makeConfig({ EMAIL_API_PROVIDER: 'none', EMAIL_API_KEY: '', EMAIL_FROM: '' }),
      logger,
    );
    const res = await svc.sendEmailVerification(
      'user@example.com',
      'http://localhost:5173/verify-email?token=secret-tok',
    );
    expect(res).toEqual({ sent: false, reason: 'EMAIL_PROVIDER_NOT_CONFIGURED' });
  });

  it('returns unconfigured when resend API key or sender is missing', async () => {
    const missingKey = createEmailService(makeConfig({ EMAIL_API_KEY: '' }), logger);
    expect(
      await missingKey.sendEmailVerification('user@example.com', 'http://localhost:5173/verify'),
    ).toEqual({ sent: false, reason: 'EMAIL_PROVIDER_NOT_CONFIGURED' });

    const missingFrom = createEmailService(makeConfig({ EMAIL_FROM: '' }), logger);
    expect(
      await missingFrom.sendPasswordReset('user@example.com', 'http://localhost:5173/reset'),
    ).toEqual({ sent: false, reason: 'EMAIL_PROVIDER_NOT_CONFIGURED' });
  });

  it('returns not implemented for unwired brevo provider', async () => {
    const svc = createEmailService(makeConfig({ EMAIL_API_PROVIDER: 'brevo' }), logger);
    expect(
      await svc.sendEmailVerification('user@example.com', 'http://localhost:5173/verify'),
    ).toEqual({ sent: false, reason: 'EMAIL_PROVIDER_NOT_IMPLEMENTED' });
  });

  it('dispatches responsive HTML and plain-text templates via Resend SDK on success', async () => {
    const send = vi.fn().mockResolvedValue({ data: { id: 'msg_test_123' }, error: null });
    const mockClient: ResendEmailClientLike = { emails: { send } };

    const svc = createEmailService(makeConfig(), logger, {
      resendClientFactory: () => mockClient,
    });

    const verifyUrl = 'https://app.example.com/verify-email?token=tok_verify_1';
    const vRes = await svc.sendEmailVerification('customer@example.com', verifyUrl);
    expect(vRes).toEqual({ sent: true });
    expect(send).toHaveBeenCalledTimes(1);
    const vPayload = send.mock.calls[0][0];
    expect(vPayload.from).toBe('onboarding@resend.dev');
    expect(vPayload.to).toEqual(['customer@example.com']);
    expect(vPayload.subject).toContain('Verify your SLICECRAFT');
    expect(vPayload.html).toContain('#D9362B');
    expect(vPayload.html).toContain(verifyUrl);
    expect(vPayload.text).toContain(verifyUrl);

    const resetUrl = 'https://app.example.com/reset-password?token=tok_reset_1';
    const rRes = await svc.sendPasswordReset('customer@example.com', resetUrl);
    expect(rRes).toEqual({ sent: true });
    expect(send).toHaveBeenCalledTimes(2);
    const rPayload = send.mock.calls[1][0];
    expect(rPayload.subject).toContain('Reset your SLICECRAFT');
    expect(rPayload.html).toContain(resetUrl);
    expect(rPayload.text).toContain(resetUrl);
  });

  it('returns failure without throwing when Resend returns an API error or throws', async () => {
    const apiErrClient: ResendEmailClientLike = {
      emails: {
        send: vi.fn().mockResolvedValue({
          data: null,
          error: { name: 'validation_error', message: 'Sensitive provider msg', statusCode: 403 },
        }),
      },
    };
    const svc1 = createEmailService(makeConfig(), logger, {
      resendClientFactory: () => apiErrClient,
    });
    expect(
      await svc1.sendEmailVerification('u@example.com', 'https://app.example.com/verify'),
    ).toEqual({ sent: false, reason: 'PROVIDER_HTTP_403' });

    const throwClient: ResendEmailClientLike = {
      emails: {
        send: vi.fn().mockRejectedValue(new Error('Network error with secret')),
      },
    };
    const svc2 = createEmailService(makeConfig(), logger, {
      resendClientFactory: () => throwClient,
    });
    expect(
      await svc2.sendPasswordReset('u@example.com', 'https://app.example.com/reset'),
    ).toEqual({ sent: false, reason: 'PROVIDER_REQUEST_FAILED' });
  });

  it('times out cleanly when provider hangs', async () => {
    const hangClient: ResendEmailClientLike = {
      emails: {
        send: vi.fn(() => new Promise(() => undefined)),
      },
    };
    const svc = createEmailService(makeConfig(), logger, {
      resendClientFactory: () => hangClient,
      timeoutMs: 25,
    });
    expect(
      await svc.sendEmailVerification('u@example.com', 'https://app.example.com/verify'),
    ).toEqual({ sent: false, reason: 'PROVIDER_TIMEOUT' });
  });

  it('refuses localhost action URLs in production', async () => {
    const send = vi.fn();
    const svc = createEmailService(
      makeConfig({
        NODE_ENV: 'production',
        CLIENT_URL: 'https://app.example.com',
        MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.net/slicecraft',
        JWT_PRIVATE_KEY: 'stub-priv',
        JWT_PUBLIC_KEY: 'stub-pub',
      }),
      logger,
      { resendClientFactory: () => ({ emails: { send } }) },
    );
    expect(
      await svc.sendEmailVerification('u@example.com', 'http://localhost:5173/verify'),
    ).toEqual({ sent: false, reason: 'INVALID_ACTION_URL' });
    expect(send).not.toHaveBeenCalled();
  });
});
