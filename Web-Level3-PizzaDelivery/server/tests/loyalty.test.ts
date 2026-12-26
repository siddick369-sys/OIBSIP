import crypto from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/config/logger';
import { loadJwtKeys, type JwtKeyPair } from '../src/modules/auth/crypto/jwt';
import { hashPassword } from '../src/modules/auth/crypto/password';
import type { EmailService } from '../src/modules/auth/email.service';
import { LoyaltyService, calculateEarnPoints } from '../src/modules/loyalty/loyalty.service';
import { LoyaltyTransactionModel } from '../src/modules/loyalty/models/loyaltyTransaction.model';
import { computeRazorpaySignature } from '../src/modules/orders/order.service';
import type {
  RazorpayOrderCreator,
  RazorpayPaymentVerifier,
} from '../src/modules/orders/order.types';
import { InMemoryAuthRepository } from './helpers/inMemoryAuthRepo';
import {
  InMemoryBusinessStore,
  InMemoryCatalogRepository,
  InMemoryInventoryRepository,
  InMemoryLoyaltyRepository,
  InMemoryOrderRepository,
} from './helpers/inMemoryBusinessRepo';

const TEST_KEY_ID = 'rzp_test_loyalty_key';
const TEST_KEY_SECRET = 'rzp_test_loyalty_secret';
const TEST_WEBHOOK_SECRET = 'rzp_test_loyalty_webhook_secret';

function extractCookie(setCookies: string[] | undefined, name: string): string | null {
  if (!setCookies) return null;
  for (const raw of setCookies) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

function signWebhookPayload(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

describe('P11 Loyalty Program — Ledger Integrity, Payment Integration, Reversals & RBAC (Unit + In-Memory)', () => {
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
  let loyaltyRepo: InMemoryLoyaltyRepository;
  let orderRepo: InMemoryOrderRepository;
  let keys: JwtKeyPair;
  let gatewayCounter: number;
  let gatewayStatusOverride: string;
  let app: ReturnType<typeof createApp>;

  async function createAndLoginUser(opts: {
    email: string;
    fullName: string;
    role?: 'customer' | 'admin';
  }) {
    const password = 'StrongPassword!1';
    const passwordHash = await hashPassword(password);
    const user = await authRepo.createUser({
      email: opts.email,
      fullName: opts.fullName,
      passwordHash,
      role: opts.role ?? 'customer',
      isEmailVerified: true,
      isActive: true,
      isSuspended: false,
      passwordChangedAt: null,
      securityVersion: 1,
    });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: opts.email, password });
    expect(loginRes.status).toBe(200);

    const setCookies = (loginRes.headers['set-cookie'] as string[] | undefined) ?? [];
    const csrf = extractCookie(setCookies, 'sc_csrf')!;
    return { user, cookies: setCookies, csrf };
  }

  async function seedCatalog(adminCookies: string[], adminCsrf: string) {
    const catRes = await request(app)
      .post('/api/v1/admin/catalog/categories')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Classics',
        slug: 'classics',
        description: 'Classic pizzas',
        displayOrder: 1,
        isActive: true,
      });
    expect(catRes.status).toBe(201);

    const createIng = async (
      name: string,
      slug: string,
      category: 'base' | 'sauce' | 'cheese',
      priceInr: number,
      stockQuantity = 10,
    ) => {
      const res = await request(app)
        .post('/api/v1/admin/catalog/ingredients')
        .set('Cookie', adminCookies)
        .set('X-CSRF-Token', adminCsrf)
        .send({
          name,
          slug,
          category,
          description: name,
          priceInr,
          unit: 'pcs',
          stockQuantity,
          lowStockThreshold: 2,
          isActive: true,
        });
      expect(res.status).toBe(201);
      return res.body.ingredient;
    };

    const base = await createIng('Hand-Tossed', 'hand-tossed', 'base', 120);
    const sauce = await createIng('Marinara', 'marinara', 'sauce', 50);
    const cheese = await createIng('Mozzarella', 'mozzarella', 'cheese', 90);

    const pizzaRes = await request(app)
      .post('/api/v1/admin/catalog/pizzas')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Margherita',
        slug: 'margherita',
        description: 'Classic margherita',
        categoryId: catRes.body.category.id,
        priceInr: 260,
        imageUrl: 'https://example.com/margherita.jpg',
        recipeIngredients: [
          { ingredientId: base.id, quantity: 1 },
          { ingredientId: sauce.id, quantity: 1 },
          { ingredientId: cheese.id, quantity: 1 },
        ],
        isFeatured: true,
        isActive: true,
      });
    expect(pizzaRes.status).toBe(201);
    return { pizza: pizzaRes.body.pizza, base, sauce, cheese };
  }

  async function createCustomerOrder(
    cookies: string[],
    csrf: string,
    pizzaId: string,
    quantity = 1,
  ) {
    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({
        customerName: 'Loyalty Customer',
        phone: '+919876543210',
        deliveryAddress: '123 Baker Street, Bengaluru',
        items: [{ itemType: 'catalog', pizzaId, quantity }],
        idempotencyKey: crypto.randomUUID(),
      });
    expect(orderRes.status).toBe(201);

    const rzpOrderRes = await request(app)
      .post(`/api/v1/orders/${orderRes.body.order.id}/razorpay-order`)
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrf)
      .send({});
    expect(rzpOrderRes.status).toBe(200);

    return {
      order: orderRes.body.order,
      razorpayOrderId: rzpOrderRes.body.razorpayOrder.razorpayOrderId as string,
    };
  }

  beforeEach(async () => {
    authRepo = new InMemoryAuthRepository();
    store = new InMemoryBusinessStore();
    catalogRepo = new InMemoryCatalogRepository(store);
    inventoryRepo = new InMemoryInventoryRepository(store);
    loyaltyRepo = new InMemoryLoyaltyRepository(store);
    orderRepo = new InMemoryOrderRepository(store);
    keys = await loadJwtKeys(config);
    gatewayCounter = 1;
    gatewayStatusOverride = 'captured';

    const orderCreator: RazorpayOrderCreator = {
      async createTestOrder(input) {
        const idx = gatewayCounter++;
        return {
          razorpayOrderId: `order_test_${idx}`,
          amountPaise: input.amountPaise,
          currency: 'INR',
          receipt: input.receipt,
          status: 'created',
          mode: 'TEST',
        };
      },
    };

    const paymentVerifier: RazorpayPaymentVerifier = {
      async fetchTestPayment(razorpayOrderId, razorpayPaymentId) {
        const order = await orderRepo.findOrderByRazorpayOrderId(razorpayOrderId);
        return {
          razorpayOrderId,
          razorpayPaymentId,
          amountPaise: order ? Math.round(order.totalInr * 100) : 0,
          currency: 'INR',
          status: gatewayStatusOverride,
          mode: 'TEST',
        };
      },
    };

    app = createApp({
      config,
      logger,
      authDeps: { repo: authRepo, keys, emailService },
      businessDeps: {
        catalogRepo,
        inventoryRepo,
        loyaltyRepo,
        orderRepo,
        paymentVerifier,
        razorpayOrderCreator: orderCreator,
        razorpayConfig: {
          keyId: TEST_KEY_ID,
          keySecret: TEST_KEY_SECRET,
          webhookSecret: TEST_WEBHOOK_SECRET,
        },
        disableRateLimit: true,
      },
    });
  });

  it('calculates integer points conservatively from subtotalInr and rejects invalid inputs', () => {
    expect(calculateEarnPoints(0)).toBe(0);
    expect(calculateEarnPoints(9)).toBe(0);
    expect(calculateEarnPoints(10)).toBe(1);
    expect(calculateEarnPoints(260)).toBe(26);
    expect(calculateEarnPoints(299)).toBe(29);
    expect(calculateEarnPoints(-50)).toBe(0);
    expect(calculateEarnPoints(Number.NaN)).toBe(0);
  });

  it('awards zero points on order creation and unverified payment, then awards once on verified capture', async () => {
    const admin = await createAndLoginUser({
      email: 'admin-loyalty@example.com',
      fullName: 'Admin',
      role: 'admin',
    });
    const { pizza } = await seedCatalog(admin.cookies, admin.csrf);
    const customer = await createAndLoginUser({
      email: 'cust-a@example.com',
      fullName: 'Customer A',
    });

    const { order, razorpayOrderId } = await createCustomerOrder(
      customer.cookies,
      customer.csrf,
      pizza.id,
      1, // subtotal 260 INR + delivery 49 INR = total 309 INR
    );

    // Order creation & razorpay-order creation award 0 points
    let summaryRes = await request(app)
      .get('/api/v1/loyalty/summary')
      .set('Cookie', customer.cookies);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.summary.balancePoints).toBe(0);

    // Invalid signature awards 0 points
    const badVerify = await request(app)
      .post(`/api/v1/orders/${order.id}/payment/verify`)
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_test_bad',
        razorpaySignature: 'invalid_signature',
      });
    expect(badVerify.status).toBe(400);

    // Uncaptured gateway payment awards 0 points
    gatewayStatusOverride = 'authorized';
    const uncapturedSig = computeRazorpaySignature(
      razorpayOrderId,
      'pay_test_auth',
      TEST_KEY_SECRET,
    );
    const uncapturedRes = await request(app)
      .post(`/api/v1/orders/${order.id}/payment/verify`)
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_test_auth',
        razorpaySignature: uncapturedSig,
      });
    expect(uncapturedRes.status).toBe(409);

    summaryRes = await request(app)
      .get('/api/v1/loyalty/summary')
      .set('Cookie', customer.cookies);
    expect(summaryRes.body.summary.balancePoints).toBe(0);

    // Valid captured payment awards 26 points (based on subtotalInr 260, not totalInr 309)
    gatewayStatusOverride = 'captured';
    const validSig = computeRazorpaySignature(
      razorpayOrderId,
      'pay_test_ok_1',
      TEST_KEY_SECRET,
    );
    const verifyRes = await request(app)
      .post(`/api/v1/orders/${order.id}/payment/verify`)
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrf)
      .send({
        razorpayOrderId,
        razorpayPaymentId: 'pay_test_ok_1',
        razorpaySignature: validSig,
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.order.status).toBe('Received');

    summaryRes = await request(app)
      .get('/api/v1/loyalty/summary')
      .set('Cookie', customer.cookies);
    expect(summaryRes.body.summary.balancePoints).toBe(26);
    expect(summaryRes.body.summary.lifetimeEarnedPoints).toBe(26);
    expect(summaryRes.body.summary.lifetimeReversedPoints).toBe(0);

    const txRes = await request(app)
      .get('/api/v1/loyalty/transactions?page=1&limit=10')
      .set('Cookie', customer.cookies);
    expect(txRes.status).toBe(200);
    expect(txRes.body.transactions).toHaveLength(1);
    expect(txRes.body.transactions[0]).toMatchObject({
      type: 'EARN',
      points: 26,
      orderId: order.id,
      orderNumber: order.orderNumber,
    });
    expect(txRes.body.transactions[0].actorUserId).toBeUndefined();
  });

  it('prevents duplicate earnings on repeated verification, duplicate webhooks, and concurrent confirmation', async () => {
    const admin = await createAndLoginUser({
      email: 'admin-dup@example.com',
      fullName: 'Admin',
      role: 'admin',
    });
    const { pizza } = await seedCatalog(admin.cookies, admin.csrf);
    const customer = await createAndLoginUser({
      email: 'cust-dup@example.com',
      fullName: 'Customer Dup',
    });

    const { order, razorpayOrderId } = await createCustomerOrder(
      customer.cookies,
      customer.csrf,
      pizza.id,
      2, // subtotal 520 INR => 52 pts
    );

    const paymentId = 'pay_test_concurrent';
    const sig = computeRazorpaySignature(razorpayOrderId, paymentId, TEST_KEY_SECRET);

    // Concurrent verification + duplicate verification
    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/v1/orders/${order.id}/payment/verify`)
        .set('Cookie', customer.cookies)
        .set('X-CSRF-Token', customer.csrf)
        .send({ razorpayOrderId, razorpayPaymentId: paymentId, razorpaySignature: sig }),
      request(app)
        .post(`/api/v1/orders/${order.id}/payment/verify`)
        .set('Cookie', customer.cookies)
        .set('X-CSRF-Token', customer.csrf)
        .send({ razorpayOrderId, razorpayPaymentId: paymentId, razorpaySignature: sig }),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    // Subsequent webhook for the same payment
    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            order_id: razorpayOrderId,
            amount: Math.round(order.totalInr * 100),
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const webhookRes1 = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_loyalty_dup_1')
      .set('x-razorpay-signature', signWebhookPayload(webhookBody, TEST_WEBHOOK_SECRET))
      .send(webhookBody);
    expect(webhookRes1.status).toBe(200);
    expect(webhookRes1.body.duplicate).toBe(true);

    const webhookRes2 = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-event-id', 'evt_loyalty_dup_1')
      .set('x-razorpay-signature', signWebhookPayload(webhookBody, TEST_WEBHOOK_SECRET))
      .send(webhookBody);
    expect(webhookRes2.status).toBe(200);
    expect(webhookRes2.body.duplicate).toBe(true);

    const summaryRes = await request(app)
      .get('/api/v1/loyalty/summary')
      .set('Cookie', customer.cookies);
    expect(summaryRes.body.summary.balancePoints).toBe(52);
    expect(store.state.loyaltyTransactions.size).toBe(1);
  });

  it('isolates customer loyalty accounts, validates pagination, and enforces ledger immutability', async () => {
    const admin = await createAndLoginUser({
      email: 'admin-iso@example.com',
      fullName: 'Admin',
      role: 'admin',
    });
    const { pizza } = await seedCatalog(admin.cookies, admin.csrf);
    const custA = await createAndLoginUser({ email: 'a@example.com', fullName: 'A' });
    const custB = await createAndLoginUser({ email: 'b@example.com', fullName: 'B' });

    const { order, razorpayOrderId } = await createCustomerOrder(
      custA.cookies,
      custA.csrf,
      pizza.id,
      1,
    );
    const sig = computeRazorpaySignature(razorpayOrderId, 'pay_iso_1', TEST_KEY_SECRET);
    await request(app)
      .post(`/api/v1/orders/${order.id}/payment/verify`)
      .set('Cookie', custA.cookies)
      .set('X-CSRF-Token', custA.csrf)
      .send({ razorpayOrderId, razorpayPaymentId: 'pay_iso_1', razorpaySignature: sig });

    // Customer B has zero balance and empty history
    const bSummary = await request(app).get('/api/v1/loyalty/summary').set('Cookie', custB.cookies);
    expect(bSummary.status).toBe(200);
    expect(bSummary.body.summary.balancePoints).toBe(0);

    const bTx = await request(app)
      .get('/api/v1/loyalty/transactions')
      .set('Cookie', custB.cookies);
    expect(bTx.status).toBe(200);
    expect(bTx.body.transactions).toEqual([]);

    // Unauthenticated gets 401
    const unauth = await request(app).get('/api/v1/loyalty/summary');
    expect(unauth.status).toBe(401);

    // Invalid pagination gets 400
    const badPage = await request(app)
      .get('/api/v1/loyalty/transactions?page=0&limit=100')
      .set('Cookie', custA.cookies);
    expect(badPage.status).toBe(400);

    // Ledger immutability at Mongoose schema level
    await expect(LoyaltyTransactionModel.updateOne({}, { $set: { points: 9999 } })).rejects.toThrow(
      /append-only/i,
    );
    await expect(LoyaltyTransactionModel.deleteOne({})).rejects.toThrow(/append-only/i);
  });

  it('reverses earned points idempotently when a paid order is cancelled, prevents negative balance, and rolls back on payment finalization failure', async () => {
    const admin = await createAndLoginUser({
      email: 'admin-rev@example.com',
      fullName: 'Admin',
      role: 'admin',
    });
    const { pizza, base } = await seedCatalog(admin.cookies, admin.csrf);
    const customer = await createAndLoginUser({
      email: 'cust-rev@example.com',
      fullName: 'Customer Rev',
    });

    const { order, razorpayOrderId } = await createCustomerOrder(
      customer.cookies,
      customer.csrf,
      pizza.id,
      1, // 26 pts
    );
    const sig = computeRazorpaySignature(razorpayOrderId, 'pay_rev_1', TEST_KEY_SECRET);
    const verifyRes = await request(app)
      .post(`/api/v1/orders/${order.id}/payment/verify`)
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrf)
      .send({ razorpayOrderId, razorpayPaymentId: 'pay_rev_1', razorpaySignature: sig });
    expect(verifyRes.status).toBe(200);

    // Admin cancels the paid order -> reverses 26 pts atomically
    const cancelRes = await request(app)
      .patch(`/api/v1/admin/orders/${order.id}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'Cancelled', note: 'Customer requested cancellation' });
    expect(cancelRes.status).toBe(200);

    const summaryAfterCancel = await request(app)
      .get('/api/v1/loyalty/summary')
      .set('Cookie', customer.cookies);
    expect(summaryAfterCancel.body.summary.balancePoints).toBe(0);
    expect(summaryAfterCancel.body.summary.lifetimeEarnedPoints).toBe(26);
    expect(summaryAfterCancel.body.summary.lifetimeReversedPoints).toBe(26);

    // Calling reverseForCancelledOrder directly a second time is idempotent
    const loyaltyService = new LoyaltyService(loyaltyRepo);
    const secondReversal = await loyaltyService.reverseForCancelledOrder(order, admin.user.id);
    expect(secondReversal?.type).toBe('REVERSAL');
    expect(store.state.loyaltyTransactions.size).toBe(2);

    // Negative balance guard: if balance is 0 and an order had an EARN entry without reversal, throw 409
    await loyaltyRepo.createTransaction({
      userId: 'user-neg-test',
      type: 'EARN',
      points: 50,
      orderId: 'ord-neg-1',
      orderNumber: 'SC-NEG-1',
      idempotencyKey: 'EARN:ord-neg-1',
      description: 'Earned',
      actorUserId: 'system',
    });
    await loyaltyRepo.createTransaction({
      userId: 'user-neg-test',
      type: 'REDEEM',
      points: -40,
      orderId: null,
      orderNumber: null,
      idempotencyKey: 'REDEEM:ord-neg-1',
      description: 'Redeemed',
      actorUserId: 'system',
    });
    await expect(
      loyaltyService.reverseForCancelledOrder(
        { id: 'ord-neg-1', orderNumber: 'SC-NEG-1', userId: 'user-neg-test' },
        admin.user.id,
      ),
    ).rejects.toMatchObject({ code: 'LOYALTY_NEGATIVE_BALANCE', statusCode: 409 });

    // Transaction rollback test: create order, deplete stock before payment verification, verify rollback leaves 0 points
    const order2 = await createCustomerOrder(customer.cookies, customer.csrf, pizza.id, 1);
    const ing = store.state.ingredients.get(base.id)!;
    ing.stockQuantity = 0; // force inventoryService.deductForOrder to throw INSUFFICIENT_STOCK inside tx
    const sig2 = computeRazorpaySignature(order2.razorpayOrderId, 'pay_fail_tx', TEST_KEY_SECRET);
    const failVerify = await request(app)
      .post(`/api/v1/orders/${order2.order.id}/payment/verify`)
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrf)
      .send({
        razorpayOrderId: order2.razorpayOrderId,
        razorpayPaymentId: 'pay_fail_tx',
        razorpaySignature: sig2,
      });
    expect(failVerify.status).toBe(409);

    const summaryAfterRollback = await request(app)
      .get('/api/v1/loyalty/summary')
      .set('Cookie', customer.cookies);
    expect(summaryAfterRollback.body.summary.balancePoints).toBe(0);
  });

  it('enforces admin RBAC and validation on reward configuration endpoints', async () => {
    const admin = await createAndLoginUser({
      email: 'admin-cfg@example.com',
      fullName: 'Admin',
      role: 'admin',
    });
    const customer = await createAndLoginUser({
      email: 'cust-cfg@example.com',
      fullName: 'Customer',
    });

    // Customer cannot access admin loyalty endpoints
    const custAdminGet = await request(app)
      .get('/api/v1/admin/loyalty/rewards')
      .set('Cookie', customer.cookies);
    expect(custAdminGet.status).toBe(403);

    const custAdminPost = await request(app)
      .post('/api/v1/admin/loyalty/rewards')
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrf)
      .send({
        code: 'free-soda',
        title: 'Free Soda',
        description: 'Chilled artisan soda',
        pointsRequired: 50,
      });
    expect(custAdminPost.status).toBe(403);

    // Admin can list default seeded rewards, create a new one, and toggle it
    const listRes = await request(app)
      .get('/api/v1/admin/loyalty/rewards')
      .set('Cookie', admin.cookies);
    expect(listRes.status).toBe(200);
    expect(listRes.body.rewards.length).toBeGreaterThanOrEqual(3);

    const createRes = await request(app)
      .post('/api/v1/admin/loyalty/rewards')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        code: 'truffle-dip',
        title: 'Truffle Garlic Dip',
        description: 'Signature truffle dip cup',
        pointsRequired: 40,
        isActive: true,
        displayOrder: 0,
      });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.reward.id as string;

    // Customer rewards endpoint includes new active reward with eligibility
    const custRewards = await request(app)
      .get('/api/v1/loyalty/rewards')
      .set('Cookie', customer.cookies);
    expect(custRewards.status).toBe(200);
    expect(custRewards.body.redemptionSupported).toBe(false);
    expect(custRewards.body.rewards.some((r: { code: string }) => r.code === 'truffle-dip')).toBe(
      true,
    );

    // Admin deactivates reward
    const patchRes = await request(app)
      .patch(`/api/v1/admin/loyalty/rewards/${createdId}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ isActive: false });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.reward.isActive).toBe(false);
  });
});
