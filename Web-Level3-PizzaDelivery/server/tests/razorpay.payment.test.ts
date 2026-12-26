import crypto from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/config/logger';
import { loadJwtKeys } from '../src/modules/auth/crypto/jwt';
import { hashPassword } from '../src/modules/auth/crypto/password';
import type { EmailService } from '../src/modules/auth/email.service';
import { CatalogService } from '../src/modules/catalog/catalog.service';
import { computeRazorpaySignature } from '../src/modules/orders/order.service';
import {
  RazorpayTestGateway,
  verifyRazorpayWebhookSignature,
} from '../src/modules/orders/razorpay.gateway';
import { InMemoryAuthRepository } from './helpers/inMemoryAuthRepo';
import {
  InMemoryBusinessStore,
  InMemoryCatalogRepository,
  InMemoryInventoryRepository,
  InMemoryOrderRepository,
} from './helpers/inMemoryBusinessRepo';

const TEST_KEY_ID = 'rzp_test_slicecraft_unit_01';
const TEST_KEY_SECRET = 'rzp_test_secret_placeholder_01';
const TEST_WEBHOOK_SECRET = 'rzp_test_webhook_secret_placeholder_01';

function signWebhookBody(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

function extractCookie(setCookies: string[] | undefined, name: string): string | null {
  if (!setCookies) return null;
  for (const raw of setCookies) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

describe('P6 Razorpay TEST Integration (Mocked Provider + HTTP API + Webhook)', () => {
  const config = parseEnv({
    NODE_ENV: 'test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_ISSUER: 'slicecraft-api',
    JWT_AUDIENCE: 'slicecraft-web',
    RAZORPAY_KEY_ID: TEST_KEY_ID,
    RAZORPAY_KEY_SECRET: TEST_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
  });
  const logger = createLogger('error', true);
  const emailService: EmailService = {
    async sendEmailVerification() {
      return { sent: true };
    },
    async sendPasswordReset() {
      return { sent: true };
    },
  };

  let authRepo: InMemoryAuthRepository;
  let store: InMemoryBusinessStore;
  let catalogRepo: InMemoryCatalogRepository;
  let inventoryRepo: InMemoryInventoryRepository;
  let orderRepo: InMemoryOrderRepository;
  let pizzaId: string;
  let baseId: string;
  let mockFetchState: {
    nextOrderId: string;
    paymentResponse: {
      id: string;
      order_id: string;
      amount: number;
      currency: string;
      status: string;
    };
  };
  let app: ReturnType<typeof createApp>;

  async function createCustomerAndLogin() {
    const password = 'StrongPassword!1';
    const passwordHash = await hashPassword(password);
    const email = `customer-${crypto.randomUUID().slice(0, 8)}@example.com`;
    await authRepo.createUser({
      email,
      fullName: 'Aarav Sharma',
      passwordHash,
      role: 'customer',
      isEmailVerified: true,
      isActive: true,
      isSuspended: false,
      passwordChangedAt: null,
      securityVersion: 1,
    });

    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);
    const cookies = (loginRes.headers['set-cookie'] as string[] | undefined) ?? [];
    const csrf = extractCookie(cookies, 'sc_csrf')!;
    return { cookies, csrf };
  }

  async function createOrderAndRazorpayOrder(cookies: string[], csrf: string) {
    const createRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        customerName: 'Aarav Sharma',
        phone: '9876543210',
        deliveryAddress: '42 MG Road, Bengaluru',
        items: [{ itemType: 'catalog', pizzaId, quantity: 1 }],
      });
    expect(createRes.status).toBe(201);
    const orderId = createRes.body.order.id as string;

    const rzpRes = await request(app)
      .post(`/api/v1/orders/${orderId}/razorpay-order`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({});
    expect(rzpRes.status).toBe(200);
    expect(rzpRes.body.razorpayOrder.mode).toBe('TEST');
    expect(rzpRes.body.razorpayOrder.currency).toBe('INR');
    expect(rzpRes.body.razorpayOrder.amountPaise).toBe(39800);
    expect(rzpRes.body.razorpayOrder.keyId).toBe(TEST_KEY_ID);

    return {
      orderId,
      razorpayOrderId: rzpRes.body.razorpayOrder.razorpayOrderId as string,
      amountPaise: rzpRes.body.razorpayOrder.amountPaise as number,
    };
  }

  beforeEach(async () => {
    authRepo = new InMemoryAuthRepository();
    store = new InMemoryBusinessStore();
    catalogRepo = new InMemoryCatalogRepository(store);
    inventoryRepo = new InMemoryInventoryRepository(store);
    orderRepo = new InMemoryOrderRepository(store);
    const keys = await loadJwtKeys(config);

    const catalogService = new CatalogService(catalogRepo);
    const category = await catalogService.createCategory({
      name: 'Classic',
      slug: 'classic',
      description: 'Classic pizzas',
      displayOrder: 1,
      isActive: true,
    });
    const base = await catalogService.createIngredient({
      name: 'Neapolitan Base',
      slug: 'neapolitan-base',
      category: 'base',
      description: 'Wood-fired dough',
      priceInr: 120,
      unit: 'pcs',
      stockQuantity: 10,
      lowStockThreshold: 2,
      isActive: true,
    });
    baseId = base.id;
    const sauce = await catalogService.createIngredient({
      name: 'San Marzano Sauce',
      slug: 'san-marzano-sauce',
      category: 'sauce',
      description: 'Crushed tomato',
      priceInr: 50,
      unit: 'pcs',
      stockQuantity: 10,
      lowStockThreshold: 2,
      isActive: true,
    });
    const cheese = await catalogService.createIngredient({
      name: 'Buffalo Mozzarella',
      slug: 'buffalo-mozzarella',
      category: 'cheese',
      description: 'Creamy mozzarella',
      priceInr: 90,
      unit: 'pcs',
      stockQuantity: 10,
      lowStockThreshold: 2,
      isActive: true,
    });
    const pizza = await catalogService.createPizza({
      name: 'Classic Margherita',
      slug: 'classic-margherita',
      description: 'Tomato, mozzarella, basil',
      categoryId: category.id,
      priceInr: 349,
      imageUrl: '',
      recipeIngredients: [
        { ingredientId: base.id, quantity: 1 },
        { ingredientId: sauce.id, quantity: 1 },
        { ingredientId: cheese.id, quantity: 1 },
      ],
      isAvailable: true,
      isFeatured: true,
      isActive: true,
    });
    pizzaId = pizza.id;

    mockFetchState = {
      nextOrderId: 'order_rzp_test_1001',
      paymentResponse: {
        id: 'pay_rzp_test_1001',
        order_id: 'order_rzp_test_1001',
        amount: 39800,
        currency: 'INR',
        status: 'captured',
      },
    };

    const mockedFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/v1/orders') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { amount: number; currency: string; receipt: string };
        return new Response(
          JSON.stringify({
            id: mockFetchState.nextOrderId,
            amount: body.amount,
            currency: body.currency,
            receipt: body.receipt,
            status: 'created',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/v1/payments/') && init?.method === 'GET') {
        return new Response(JSON.stringify(mockFetchState.paymentResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: { description: 'Not found' } }), { status: 404 });
    };

    const gateway = new RazorpayTestGateway(TEST_KEY_ID, TEST_KEY_SECRET, mockedFetch);

    app = createApp({
      config,
      logger,
      authDeps: { repo: authRepo, keys, emailService },
      businessDeps: {
        catalogRepo,
        inventoryRepo,
        orderRepo,
        paymentVerifier: gateway,
        razorpayOrderCreator: gateway,
        razorpayConfig: {
          keyId: TEST_KEY_ID,
          keySecret: TEST_KEY_SECRET,
          webhookSecret: TEST_WEBHOOK_SECRET,
        },
        disableRateLimit: true,
      },
    });
  });

  it('rejects LIVE credentials in RazorpayTestGateway and rejects client-provided amount/currency on order creation', async () => {
    expect(() => new RazorpayTestGateway('rzp_live_123456', TEST_KEY_SECRET)).toThrow(
      /LIVE credentials are forbidden/,
    );

    const { cookies, csrf } = await createCustomerAndLogin();
    const createRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        customerName: 'Aarav Sharma',
        phone: '9876543210',
        deliveryAddress: '42 MG Road, Bengaluru',
        items: [{ itemType: 'catalog', pizzaId, quantity: 1 }],
      });
    const orderId = createRes.body.order.id as string;

    const tamperedRes = await request(app)
      .post(`/api/v1/orders/${orderId}/razorpay-order`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({ amount: 100, currency: 'USD', status: 'captured' });
    expect(tamperedRes.status).toBe(400);
    expect(tamperedRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('completes a successful TEST payment and handles duplicate verification idempotently', async () => {
    const { cookies, csrf } = await createCustomerAndLogin();
    const { orderId, razorpayOrderId } = await createOrderAndRazorpayOrder(cookies, csrf);

    const sig = computeRazorpaySignature(razorpayOrderId, 'pay_rzp_test_1001', TEST_KEY_SECRET);

    const verifyRes = await request(app)
      .post(`/api/v1/orders/${orderId}/payment/verify`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_rzp_test_1001',
        razorpaySignature: sig,
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.order.status).toBe('Received');
    expect(verifyRes.body.order.payment.status).toBe('Paid (Test Mode)');
    expect(verifyRes.body.order.payment.verifiedByBackend).toBe(true);
    expect(verifyRes.body.order.inventoryDeducted).toBe(true);
    expect((await inventoryRepo.findIngredientById(baseId))?.stockQuantity).toBe(9);

    // Duplicate verification replay does not double-deduct stock
    const replayRes = await request(app)
      .post(`/api/v1/orders/${orderId}/payment/verify`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_rzp_test_1001',
        razorpaySignature: sig,
      });

    expect(replayRes.status).toBe(200);
    expect(replayRes.body.order.status).toBe('Received');
    expect((await inventoryRepo.findIngredientById(baseId))?.stockQuantity).toBe(9);
  });

  it('rejects invalid signature, wrong amount, wrong currency, and uncaptured payment', async () => {
    const { cookies, csrf } = await createCustomerAndLogin();
    const { orderId, razorpayOrderId } = await createOrderAndRazorpayOrder(cookies, csrf);

    // 1. Invalid signature
    const badSigRes = await request(app)
      .post(`/api/v1/orders/${orderId}/payment/verify`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_rzp_test_1001',
        razorpaySignature: '0'.repeat(64),
      });
    expect(badSigRes.status).toBe(400);
    expect(badSigRes.body.error.code).toBe('PAYMENT_SIGNATURE_INVALID');

    const validSig = computeRazorpaySignature(razorpayOrderId, 'pay_rzp_test_1001', TEST_KEY_SECRET);

    // 2. Wrong amount from Razorpay API
    mockFetchState.paymentResponse = {
      id: 'pay_rzp_test_1001',
      order_id: razorpayOrderId,
      amount: 100,
      currency: 'INR',
      status: 'captured',
    };
    const badAmtRes = await request(app)
      .post(`/api/v1/orders/${orderId}/payment/verify`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_rzp_test_1001',
        razorpaySignature: validSig,
      });
    expect(badAmtRes.status).toBe(400);
    expect(badAmtRes.body.error.code).toBe('PAYMENT_AMOUNT_MISMATCH');

    // 3. Wrong currency from Razorpay API
    mockFetchState.paymentResponse = {
      id: 'pay_rzp_test_1001',
      order_id: razorpayOrderId,
      amount: 39800,
      currency: 'USD',
      status: 'captured',
    };
    const badCurrRes = await request(app)
      .post(`/api/v1/orders/${orderId}/payment/verify`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_rzp_test_1001',
        razorpaySignature: validSig,
      });
    expect(badCurrRes.status).toBe(400);
    expect(badCurrRes.body.error.code).toBe('PAYMENT_CURRENCY_MISMATCH');

    // 4. Uncaptured payment (authorized only)
    mockFetchState.paymentResponse = {
      id: 'pay_rzp_test_1001',
      order_id: razorpayOrderId,
      amount: 39800,
      currency: 'INR',
      status: 'authorized',
    };
    const uncapturedRes = await request(app)
      .post(`/api/v1/orders/${orderId}/payment/verify`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_rzp_test_1001',
        razorpaySignature: validSig,
      });
    expect(uncapturedRes.status).toBe(409);
    expect(uncapturedRes.body.error.code).toBe('PAYMENT_NOT_CAPTURED');

    // Stock and order remain untouched
    expect((await orderRepo.findOrderById(orderId))?.status).toBe('Pending Payment');
    expect((await inventoryRepo.findIngredientById(baseId))?.stockQuantity).toBe(10);
  });

  it('rejects invalid webhook signature and processes valid captured webhook idempotently', async () => {
    const { cookies, csrf } = await createCustomerAndLogin();
    const { orderId, razorpayOrderId, amountPaise } = await createOrderAndRazorpayOrder(cookies, csrf);

    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_webhook_01',
            order_id: razorpayOrderId,
            amount: amountPaise,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });

    // Invalid webhook signature
    const badWebhookRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', 'invalid_signature')
      .set('X-Razorpay-Event-Id', 'evt_bad_01')
      .send(webhookBody);
    expect(badWebhookRes.status).toBe(400);
    expect(badWebhookRes.body.error.code).toBe('WEBHOOK_SIGNATURE_INVALID');
    expect((await orderRepo.findOrderById(orderId))?.status).toBe('Pending Payment');

    // Valid raw-body webhook signature
    const validWebhookSig = signWebhookBody(webhookBody, TEST_WEBHOOK_SECRET);
    expect(verifyRazorpayWebhookSignature(Buffer.from(webhookBody), validWebhookSig, TEST_WEBHOOK_SECRET)).toBe(true);

    const okRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', validWebhookSig)
      .set('X-Razorpay-Event-Id', 'evt_cap_01')
      .send(webhookBody);
    expect(okRes.status).toBe(200);
    expect(okRes.body.processed).toBe(true);
    expect((await orderRepo.findOrderById(orderId))?.status).toBe('Received');
    expect((await inventoryRepo.findIngredientById(baseId))?.stockQuantity).toBe(9);

    // Duplicate webhook with same event ID
    const dupRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', validWebhookSig)
      .set('X-Razorpay-Event-Id', 'evt_cap_01')
      .send(webhookBody);
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.duplicate).toBe(true);
    expect((await inventoryRepo.findIngredientById(baseId))?.stockQuantity).toBe(9);
  });

  it('handles failed payment, uncaptured authorized webhook, and out-of-order webhooks safely', async () => {
    const { cookies, csrf } = await createCustomerAndLogin();
    const { orderId, razorpayOrderId, amountPaise } = await createOrderAndRazorpayOrder(cookies, csrf);

    // 1. payment.authorized must NOT mark order paid
    const authBody = JSON.stringify({
      event: 'payment.authorized',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_auth_01',
            order_id: razorpayOrderId,
            amount: amountPaise,
            currency: 'INR',
            status: 'authorized',
          },
        },
      },
    });
    const authRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', signWebhookBody(authBody, TEST_WEBHOOK_SECRET))
      .set('X-Razorpay-Event-Id', 'evt_auth_01')
      .send(authBody);
    expect(authRes.status).toBe(200);
    expect(authRes.body.ignored).toBe(true);
    expect((await orderRepo.findOrderById(orderId))?.status).toBe('Pending Payment');

    // 2. payment.failed transitions Pending Payment -> Failed
    const failBody = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_fail_01',
            order_id: razorpayOrderId,
            amount: amountPaise,
            currency: 'INR',
            status: 'failed',
          },
        },
      },
    });
    const failRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', signWebhookBody(failBody, TEST_WEBHOOK_SECRET))
      .set('X-Razorpay-Event-Id', 'evt_fail_01')
      .send(failBody);
    expect(failRes.status).toBe(200);
    expect(failRes.body.processed).toBe(true);
    const failedOrder = await orderRepo.findOrderById(orderId);
    expect(failedOrder?.status).toBe('Failed');
    expect(failedOrder?.payment.status).toBe('Failed');

    // 3. Out-of-order payment.failed arriving AFTER payment.captured on a new order is safely ignored
    mockFetchState.nextOrderId = 'order_rzp_test_1002';
    const second = await createOrderAndRazorpayOrder(cookies, csrf);
    const capBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_cap_02',
            order_id: second.razorpayOrderId,
            amount: second.amountPaise,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', signWebhookBody(capBody, TEST_WEBHOOK_SECRET))
      .set('X-Razorpay-Event-Id', 'evt_cap_02')
      .send(capBody);

    const lateFailBody = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_fail_02',
            order_id: second.razorpayOrderId,
            amount: second.amountPaise,
            currency: 'INR',
            status: 'failed',
          },
        },
      },
    });
    const lateFailRes = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', signWebhookBody(lateFailBody, TEST_WEBHOOK_SECRET))
      .set('X-Razorpay-Event-Id', 'evt_fail_late_02')
      .send(lateFailBody);
    expect(lateFailRes.status).toBe(200);
    expect(lateFailRes.body.ignored).toBe(true);
    expect((await orderRepo.findOrderById(second.orderId))?.status).toBe('Received');
  });

  it('handles concurrent webhook processing without double-deducting stock', async () => {
    const { cookies, csrf } = await createCustomerAndLogin();
    const { orderId, razorpayOrderId, amountPaise } = await createOrderAndRazorpayOrder(cookies, csrf);

    const body = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_conc_01',
            order_id: razorpayOrderId,
            amount: amountPaise,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const sig = signWebhookBody(body, TEST_WEBHOOK_SECRET);

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/webhooks/razorpay')
        .set('Content-Type', 'application/json')
        .set('X-Razorpay-Signature', sig)
        .set('X-Razorpay-Event-Id', 'evt_conc_a')
        .send(body),
      request(app)
        .post('/api/v1/webhooks/razorpay')
        .set('Content-Type', 'application/json')
        .set('X-Razorpay-Signature', sig)
        .set('X-Razorpay-Event-Id', 'evt_conc_b')
        .send(body),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    const processedCount = [res1.body.processed, res2.body.processed].filter(Boolean).length;
    expect(processedCount).toBe(1);
    expect((await orderRepo.findOrderById(orderId))?.status).toBe('Received');
    expect((await inventoryRepo.findIngredientById(baseId))?.stockQuantity).toBe(9);
  });

  it('preserves atomic stock/order/payment consistency and flags reconciliation when payment succeeds but finalization fails', async () => {
    const { cookies, csrf } = await createCustomerAndLogin();
    const { orderId, razorpayOrderId } = await createOrderAndRazorpayOrder(cookies, csrf);

    // Deplete stock after order creation so finalization fails
    await inventoryRepo.adjustIngredientStockAtomically(baseId, -10);

    const sig = computeRazorpaySignature(razorpayOrderId, 'pay_rzp_test_1001', TEST_KEY_SECRET);
    const verifyRes = await request(app)
      .post(`/api/v1/orders/${orderId}/payment/verify`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_rzp_test_1001',
        razorpaySignature: sig,
      });

    expect(verifyRes.status).toBe(409);
    expect(verifyRes.body.error.code).toBe('INSUFFICIENT_STOCK');

    const order = await orderRepo.findOrderById(orderId);
    expect(order?.status).toBe('Pending Payment');
    expect(order?.inventoryDeducted).toBe(false);
    expect(order?.payment.needsReconciliation).toBe(true);
    expect(order?.payment.finalizationError).toContain('Insufficient stock');
  });
});
