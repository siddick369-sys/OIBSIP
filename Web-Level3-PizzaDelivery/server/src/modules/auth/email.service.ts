import { Resend } from 'resend';
import type { AppConfig } from '../../config/env';
import type { Logger } from '../../config/logger';
import {
  renderEmailVerificationTemplate,
  renderPasswordResetTemplate,
  type RenderedEmailTemplate,
} from './email.templates';

export interface EmailSendResult {
  sent: boolean;
  reason?: string;
}

export interface EmailService {
  sendEmailVerification(to: string, verificationUrl: string): Promise<EmailSendResult>;
  sendPasswordReset(to: string, resetUrl: string): Promise<EmailSendResult>;
}

export interface ResendEmailClientLike {
  emails: {
    send(payload: {
      from: string;
      to: string[];
      subject: string;
      html: string;
      text: string;
    }): Promise<{ data: { id: string } | null; error: { name?: string; message?: string; statusCode?: number | null } | null }>;
  };
}

export interface CreateEmailServiceOptions {
  resendClientFactory?: (apiKey: string) => ResendEmailClientLike;
  timeoutMs?: number;
}

const DEFAULT_EMAIL_TIMEOUT_MS = 10_000;

function isProductionLocalhostUrl(urlStr: string, nodeEnv: AppConfig['NODE_ENV']): boolean {
  if (nodeEnv !== 'production') return false;
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0';
  } catch {
    return true;
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('EMAIL_PROVIDER_TIMEOUT')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Configurable transactional email service abstraction backed by the official Resend SDK.
 * - Never logs API keys, tokens, verification links, or reset URLs.
 * - Never simulates delivery when no provider key/sender is configured.
 * - Preserves `EMAIL_API_PROVIDER=none` for local/test environments.
 */
export function createEmailService(
  config: AppConfig,
  logger: Logger,
  options: CreateEmailServiceOptions = {},
): EmailService {
  const timeoutMs = options.timeoutMs ?? DEFAULT_EMAIL_TIMEOUT_MS;
  const apiKey = config.EMAIL_API_KEY?.trim() ?? '';
  const fromAddress = config.EMAIL_FROM?.trim() ?? '';

  const resendClient: ResendEmailClientLike | null =
    config.EMAIL_API_PROVIDER === 'resend' && apiKey && fromAddress
      ? options.resendClientFactory
        ? options.resendClientFactory(apiKey)
        : (new Resend(apiKey) as unknown as ResendEmailClientLike)
      : null;

  const dispatchTemplate = async (
    to: string,
    template: RenderedEmailTemplate,
    actionUrl: string,
    eventType: 'email_verification' | 'password_reset',
  ): Promise<EmailSendResult> => {
    if (config.EMAIL_API_PROVIDER === 'none') {
      logger.warn('Email provider not configured; message not sent', {
        eventType,
        provider: 'none',
      });
      return { sent: false, reason: 'EMAIL_PROVIDER_NOT_CONFIGURED' };
    }

    if (config.EMAIL_API_PROVIDER !== 'resend') {
      logger.warn('Email provider adapter not yet wired', {
        eventType,
        provider: config.EMAIL_API_PROVIDER,
      });
      return { sent: false, reason: 'EMAIL_PROVIDER_NOT_IMPLEMENTED' };
    }

    if (!apiKey || !fromAddress || !resendClient) {
      logger.warn('Resend provider missing API key or sender address; message not sent', {
        eventType,
        provider: 'resend',
      });
      return { sent: false, reason: 'EMAIL_PROVIDER_NOT_CONFIGURED' };
    }

    if (isProductionLocalhostUrl(actionUrl, config.NODE_ENV)) {
      logger.error('Refused to send production email containing localhost or invalid URL', {
        eventType,
        provider: 'resend',
      });
      return { sent: false, reason: 'INVALID_ACTION_URL' };
    }

    try {
      const result = await withTimeout(
        resendClient.emails.send({
          from: fromAddress,
          to: [to],
          subject: template.subject,
          html: template.html,
          text: template.text,
        }),
        timeoutMs,
      );

      if (result.error) {
        const statusCode =
          typeof result.error.statusCode === 'number' ? result.error.statusCode : undefined;
        logger.error('Resend API delivery failed', {
          eventType,
          provider: 'resend',
          status: statusCode,
          errorName: result.error.name ?? 'ResendError',
        });
        return {
          sent: false,
          reason: statusCode ? `PROVIDER_HTTP_${statusCode}` : 'PROVIDER_ERROR',
        };
      }

      logger.info('Transactional email dispatched', {
        eventType,
        provider: 'resend',
        messageId: result.data?.id ?? undefined,
      });
      return { sent: true };
    } catch (err) {
      const isTimeout = err instanceof Error && err.message === 'EMAIL_PROVIDER_TIMEOUT';
      logger.error('Resend SDK call failed', {
        eventType,
        provider: 'resend',
        reason: isTimeout ? 'PROVIDER_TIMEOUT' : 'PROVIDER_REQUEST_FAILED',
      });
      return {
        sent: false,
        reason: isTimeout ? 'PROVIDER_TIMEOUT' : 'PROVIDER_REQUEST_FAILED',
      };
    }
  };

  return {
    async sendEmailVerification(to, verificationUrl) {
      return dispatchTemplate(
        to,
        renderEmailVerificationTemplate(verificationUrl),
        verificationUrl,
        'email_verification',
      );
    },
    async sendPasswordReset(to, resetUrl) {
      return dispatchTemplate(
        to,
        renderPasswordResetTemplate(resetUrl),
        resetUrl,
        'password_reset',
      );
    },
  };
}
