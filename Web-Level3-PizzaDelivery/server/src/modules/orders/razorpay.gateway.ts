import crypto from 'node:crypto';
import { AppError } from '../../common/errors/AppError';
import type { AppConfig } from '../../config/env';
import type {
  CreatedRazorpayOrder,
  RazorpayOrderCreator,
  RazorpayPaymentVerifier,
  VerifiedRazorpayPaymentDetails,
} from './order.types';

const RAZORPAY_API_BASE_URL = 'https://api.razorpay.com/v1';
const SAFE_RAZORPAY_ID_RE = /^[a-zA-Z0-9_]{1,128}$/;

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  providedSignature: string | undefined,
  webhookSecret: string | undefined,
): boolean {
  if (!webhookSecret || !providedSignature) return false;
  if (typeof rawBody === 'string' && rawBody.length === 0) return false;
  if (Buffer.isBuffer(rawBody) && rawBody.length === 0) return false;

  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(providedSignature.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export class RazorpayTestGateway implements RazorpayPaymentVerifier, RazorpayOrderCreator {
  private readonly authHeader: string;

  constructor(
    keyId: string,
    keySecret: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    if (!keyId || !keyId.startsWith('rzp_test_') || keyId.startsWith('rzp_live_')) {
      throw new AppError(
        'Razorpay TEST key ID (rzp_test_*) is required; LIVE credentials are forbidden',
        503,
        'PAYMENT_MODE_INVALID',
      );
    }
    if (!keySecret) {
      throw new AppError('Razorpay TEST key secret is not configured', 503, 'PAYMENT_GATEWAY_UNAVAILABLE');
    }

    const encoded = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
    this.authHeader = `Basic ${encoded}`;
  }

  async createTestOrder(input: {
    amountPaise: number;
    currency: 'INR';
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<CreatedRazorpayOrder> {
    if (input.currency !== 'INR') {
      throw new AppError('Only INR currency is supported', 400, 'PAYMENT_CURRENCY_MISMATCH');
    }
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new AppError('Invalid Razorpay order amount in paise', 400, 'PAYMENT_AMOUNT_MISMATCH');
    }

    let response: Response;
    try {
      response = await this.fetchFn(`${RAZORPAY_API_BASE_URL}/orders`, {
        method: 'POST',
        headers: {
          Authorization: this.authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: input.amountPaise,
          currency: 'INR',
          receipt: input.receipt,
          notes: input.notes ?? {},
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new AppError(
        'Unable to reach Razorpay TEST API to create order',
        502,
        'RAZORPAY_ORDER_CREATE_FAILED',
      );
    }

    if (!response.ok) {
      throw new AppError(
        `Razorpay TEST order creation failed (HTTP ${response.status})`,
        502,
        'RAZORPAY_ORDER_CREATE_FAILED',
      );
    }

    const data = (await response.json()) as {
      id?: unknown;
      amount?: unknown;
      currency?: unknown;
      receipt?: unknown;
      status?: unknown;
    };

    if (
      typeof data.id !== 'string' ||
      !data.id ||
      typeof data.amount !== 'number' ||
      data.amount !== input.amountPaise ||
      data.currency !== 'INR'
    ) {
      throw new AppError(
        'Razorpay TEST order response failed integrity validation',
        502,
        'RAZORPAY_ORDER_CREATE_FAILED',
      );
    }

    return {
      razorpayOrderId: data.id,
      amountPaise: data.amount,
      currency: 'INR',
      receipt: typeof data.receipt === 'string' ? data.receipt : input.receipt,
      status: typeof data.status === 'string' ? data.status : 'created',
      mode: 'TEST',
    };
  }

  async fetchTestPayment(
    _razorpayOrderId: string,
    razorpayPaymentId: string,
  ): Promise<VerifiedRazorpayPaymentDetails> {
    if (!SAFE_RAZORPAY_ID_RE.test(razorpayPaymentId)) {
      throw new AppError('Invalid Razorpay payment ID format', 400, 'PAYMENT_ID_INVALID');
    }

    let response: Response;
    try {
      response = await this.fetchFn(
        `${RAZORPAY_API_BASE_URL}/payments/${encodeURIComponent(razorpayPaymentId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: this.authHeader,
          },
          signal: AbortSignal.timeout(10_000),
        },
      );
    } catch {
      throw new AppError(
        'Unable to reach Razorpay TEST API to verify payment',
        502,
        'RAZORPAY_PAYMENT_FETCH_FAILED',
      );
    }

    if (!response.ok) {
      throw new AppError(
        `Razorpay TEST payment fetch failed (HTTP ${response.status})`,
        502,
        'RAZORPAY_PAYMENT_FETCH_FAILED',
      );
    }

    const data = (await response.json()) as {
      id?: unknown;
      order_id?: unknown;
      amount?: unknown;
      currency?: unknown;
      status?: unknown;
    };

    if (
      typeof data.id !== 'string' ||
      typeof data.order_id !== 'string' ||
      typeof data.amount !== 'number' ||
      typeof data.currency !== 'string' ||
      typeof data.status !== 'string'
    ) {
      throw new AppError(
        'Razorpay TEST payment response is malformed',
        502,
        'RAZORPAY_PAYMENT_FETCH_FAILED',
      );
    }

    return {
      razorpayOrderId: data.order_id,
      razorpayPaymentId: data.id,
      amountPaise: data.amount,
      currency: data.currency,
      status: data.status,
      mode: 'TEST',
    };
  }
}

export function createRazorpayTestGateway(config: AppConfig): RazorpayTestGateway | undefined {
  if (!config.RAZORPAY_KEY_ID || !config.RAZORPAY_KEY_SECRET) {
    return undefined;
  }
  return new RazorpayTestGateway(config.RAZORPAY_KEY_ID, config.RAZORPAY_KEY_SECRET);
}
