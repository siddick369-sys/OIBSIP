import crypto from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/config/logger';
import { loadJwtKeys, type JwtKeyPair } from '../src/modules/auth/crypto/jwt';
import { hashPassword } from '../src/modules/auth/crypto/password';
import type { EmailService } from '../src/modules/auth/email.service';
import { computeRazorpaySignature } from '../src/modules/orders/order.service';
import type {
  RazorpayOrderCreator,
  RazorpayPaymentVerifier,
} from '../src/modules/orders/order.types';
import { ReviewService } from '../src/modules/reviews/review.service';
import { InMemoryAuthRepository } from './helpers/inMemoryAuthRepo';
import {
  InMemoryBusinessStore,
  InMemoryCatalogRepository,
  InMemoryInventoryRepository,
  InMemoryLoyaltyRepository,
  InMemoryOrderRepository,
  InMemoryReviewRepository,
} from './helpers/inMemoryBusinessRepo';

const TEST_KEY_ID = 'rzp_test_review_key';
const TEST_KEY_SECRET = 'rzp_test_review_secret';

function extractCookie(setCookies: string[] | undefined, name: string): string | null {
  if (!setCookies) return null;
  for (const raw of setCookies) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

describe('P12 Customer Reviews & Ratings — Eligibility, Uniqueness, Moderation & Aggregates (Unit + In-Memory)', () => {
  const config = parseEnv({
    NODE_ENV: 'test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_ISSUER: 'slicecraft-api',
    JWT_AUDIENCE: 'slicecraft-web',
    RAZORPAY_KEY_ID: TEST_KEY_ID,
    RAZORPAY_KEY_SECRET: TEST_KEY_SECRET,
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
  let reviewRepo: InMemoryReviewRepository;
  let keys: JwtKeyPair;
  let gatewayCounter: number;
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
          stockQuantity: 30,
          lowStockThreshold: 3,
          isActive: true,
        });
      expect(res.status).toBe(201);
      return res.body.ingredient;
    };

    const base = await createIng('Hand-Tossed', 'hand-tossed', 'base', 120);
    const sauce = await createIng('Marinara', 'marinara', 'sauce', 50);
    const cheese = await createIng('Mozzarella', 'mozzarella', 'cheese', 90);

    const p1Res = await request(app)
      .post('/api/v1/admin/catalog/pizzas')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Margherita Classica',
        slug: 'margherita-classica',
        description: 'Classic margherita',
        categoryId: catRes.body.category.id,
        priceInr: 260,
        imageUrl: 'https://example.com/m.jpg',
        recipeIngredients: [
          { ingredientId: base.id, quantity: 1 },
          { ingredientId: sauce.id, quantity: 1 },
          { ingredientId: cheese.id, quantity: 1 },
        ],
        isFeatured: true,
        isActive: true,
      });
    expect(p1Res.status).toBe(201);

    const p2Res = await request(app)
      .post('/api/v1/admin/catalog/pizzas')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Pepperoni Feast',
        slug: 'pepperoni-feast',
        description: 'Crispy pepperoni',
        categoryId: catRes.body.category.id,
        priceInr: 360,
        imageUrl: 'https://example.com/p.jpg',
        recipeIngredients: [
          { ingredientId: base.id, quantity: 1 },
          { ingredientId: sauce.id, quantity: 1 },
          { ingredientId: cheese.id, quantity: 1 },
        ],
        isFeatured: false,
        isActive: true,
      });
    expect(p2Res.status).toBe(201);

    return { pizza1: p1Res.body.pizza, pizza2: p2Res.body.pizza };
  }

  async function createOrderAndAdvance(
    custCookies: string[],
    custCsrf: string,
    adminCookies: string[],
    adminCsrf: string,
    pizzaId: string,
    targetStatus: 'Pending Payment' | 'Received' | 'In Kitchen' | 'Delivered' | 'Cancelled' | 'Failed',
  ) {
    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', custCookies)
      .set('X-CSRF-Token', custCsrf)
      .send({
        customerName: 'Reviewer',
        phone: '+919876543210',
        deliveryAddress: '10 Pizza Lane, Bengaluru',
        items: [{ itemType: 'catalog', pizzaId, quantity: 1 }],
        idempotencyKey: crypto.randomUUID(),
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id as string;

    if (targetStatus === 'Pending Payment') return orderRes.body.order;

    if (targetStatus === 'Failed') {
      const failRes = await request(app)
        .patch(`/api/v1/admin/orders/${orderId}/status`)
        .set('Cookie', adminCookies)
        .set('X-CSRF-Token', adminCsrf)
        .send({ status: 'Failed' });
      expect(failRes.status).toBe(200);
      return failRes.body.order;
    }

    if (targetStatus === 'Cancelled') {
      const cancelRes = await request(app)
        .patch(`/api/v1/admin/orders/${orderId}/status`)
        .set('Cookie', adminCookies)
        .set('X-CSRF-Token', adminCsrf)
        .send({ status: 'Cancelled' });
      expect(cancelRes.status).toBe(200);
      return cancelRes.body.order;
    }

    const rzpRes = await request(app)
      .post(`/api/v1/orders/${orderId}/razorpay-order`)
      .set('Cookie', custCookies)
      .set('X-CSRF-Token', custCsrf)
      .send({});
    expect(rzpRes.status).toBe(200);
    const razorpayOrderId = rzpRes.body.razorpayOrder.razorpayOrderId as string;
    const paymentId = `pay_${crypto.randomBytes(4).toString('hex')}`;
    const sig = computeRazorpaySignature(razorpayOrderId, paymentId, TEST_KEY_SECRET);

    const verifyRes = await request(app)
      .post(`/api/v1/orders/${orderId}/payment/verify`)
      .set('Cookie', custCookies)
      .set('X-CSRF-Token', custCsrf)
      .send({ razorpayOrderId, razorpayPaymentId: paymentId, razorpaySignature: sig });
    expect(verifyRes.status).toBe(200);

    if (targetStatus === 'Received') return verifyRes.body.order;

    const kRes = await request(app)
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({ status: 'In Kitchen' });
    expect(kRes.status).toBe(200);
    if (targetStatus === 'In Kitchen') return kRes.body.order;

    const outRes = await request(app)
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({ status: 'Out for Delivery' });
    expect(outRes.status).toBe(200);

    const delRes = await request(app)
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({ status: 'Delivered' });
    expect(delRes.status).toBe(200);
    return delRes.body.order;
  }

  beforeEach(async () => {
    authRepo = new InMemoryAuthRepository();
    store = new InMemoryBusinessStore();
    catalogRepo = new InMemoryCatalogRepository(store);
    inventoryRepo = new InMemoryInventoryRepository(store);
    loyaltyRepo = new InMemoryLoyaltyRepository(store);
    orderRepo = new InMemoryOrderRepository(store);
    reviewRepo = new InMemoryReviewRepository(store);
    keys = await loadJwtKeys(config);
    gatewayCounter = 1;

    const orderCreator: RazorpayOrderCreator = {
      async createTestOrder(input) {
        return {
          razorpayOrderId: `order_test_${gatewayCounter++}`,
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
          status: 'captured',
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
        reviewRepo,
        paymentVerifier,
        razorpayOrderCreator: orderCreator,
        razorpayConfig: {
          keyId: TEST_KEY_ID,
          keySecret: TEST_KEY_SECRET,
        },
        disableRateLimit: true,
      },
    });
  });

  it('enforces order delivery eligibility, pizza membership, ownership, and rating/field validation', async () => {
    const admin = await createAndLoginUser({
      email: 'admin-rev1@example.com',
      fullName: 'Admin',
      role: 'admin',
    });
    const { pizza1, pizza2 } = await seedCatalog(admin.cookies, admin.csrf);
    const custA = await createAndLoginUser({ email: 'rev-a@example.com', fullName: 'Aarav' });
    const custB = await createAndLoginUser({ email: 'rev-b@example.com', fullName: 'Diya' });

    const pendingOrder = await createOrderAndAdvance(
      custA.cookies,
      custA.csrf,
      admin.cookies,
      admin.csrf,
      pizza1.id,
      'Pending Payment',
    );
    const receivedOrder = await createOrderAndAdvance(
      custA.cookies,
      custA.csrf,
      admin.cookies,
      admin.csrf,
      pizza1.id,
      'Received',
    );
    const cancelledOrder = await createOrderAndAdvance(
      custA.cookies,
      custA.csrf,
      admin.cookies,
      admin.csrf,
      pizza1.id,
      'Cancelled',
    );
    const failedOrder = await createOrderAndAdvance(
      custA.cookies,
      custA.csrf,
      admin.cookies,
      admin.csrf,
      pizza1.id,
      'Failed',
    );
    const deliveredOrder = await createOrderAndAdvance(
      custA.cookies,
      custA.csrf,
      admin.cookies,
      admin.csrf,
      pizza1.id,
      'Delivered',
    );

    // Non-delivered, cancelled, and failed orders cannot be reviewed
    for (const badOrder of [pendingOrder, receivedOrder, cancelledOrder, failedOrder]) {
      const res = await request(app)
        .post('/api/v1/reviews')
        .set('Cookie', custA.cookies)
        .set('X-CSRF-Token', custA.csrf)
        .send({ pizzaId: pizza1.id, orderId: badOrder.id, rating: 5, comment: 'Great' });
      expect(res.status).toBe(403);
    }

    // Pizza not in the delivered order is rejected
    const wrongPizzaRes = await request(app)
      .post('/api/v1/reviews')
      .set('Cookie', custA.cookies)
      .set('X-CSRF-Token', custA.csrf)
      .send({ pizzaId: pizza2.id, orderId: deliveredOrder.id, rating: 5, comment: 'Wrong' });
    expect(wrongPizzaRes.status).toBe(400);

    // Customer B cannot review Customer A's delivered order
    const otherUserRes = await request(app)
      .post('/api/v1/reviews')
      .set('Cookie', custB.cookies)
      .set('X-CSRF-Token', custB.csrf)
      .send({ pizzaId: pizza1.id, orderId: deliveredOrder.id, rating: 5, comment: 'Stealing' });
    expect(otherUserRes.status).toBe(404);

    // Invalid ratings (0, 6, 3.5) and protected fields rejected
    for (const badRating of [0, 6, 3.5]) {
      const r = await request(app)
        .post('/api/v1/reviews')
        .set('Cookie', custA.cookies)
        .set('X-CSRF-Token', custA.csrf)
        .send({ pizzaId: pizza1.id, orderId: deliveredOrder.id, rating: badRating });
      expect(r.status).toBe(400);
    }

    const protectedFieldRes = await request(app)
      .post('/api/v1/reviews')
      .set('Cookie', custA.cookies)
      .set('X-CSRF-Token', custA.csrf)
      .send({
        pizzaId: pizza1.id,
        orderId: deliveredOrder.id,
        rating: 5,
        status: 'Approved',
      });
    expect(protectedFieldRes.status).toBe(400);

    // Valid delivered order review succeeds with Pending status
    const okRes = await request(app)
      .post('/api/v1/reviews')
      .set('Cookie', custA.cookies)
      .set('X-CSRF-Token', custA.csrf)
      .send({
        pizzaId: pizza1.id,
        orderId: deliveredOrder.id,
        rating: 5,
        comment: 'Crisp wood-fired crust!',
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.review.status).toBe('Pending');
  });

  it('prevents duplicate and concurrent duplicate reviews and normalizes MongoDB duplicate key errors', async () => {
    const admin = await createAndLoginUser({
      email: 'admin-dup@example.com',
      fullName: 'Admin',
      role: 'admin',
    });
    const { pizza1 } = await seedCatalog(admin.cookies, admin.csrf);
    const cust = await createAndLoginUser({ email: 'dup@example.com', fullName: 'Dup User' });
    const delivered = await createOrderAndAdvance(
      cust.cookies,
      cust.csrf,
      admin.cookies,
      admin.csrf,
      pizza1.id,
      'Delivered',
    );

    // Concurrent submissions for the same (user, order, pizza)
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/reviews')
        .set('Cookie', cust.cookies)
        .set('X-CSRF-Token', cust.csrf)
        .send({ pizzaId: pizza1.id, orderId: delivered.id, rating: 4, comment: 'First' }),
      request(app)
        .post('/api/v1/reviews')
        .set('Cookie', cust.cookies)
        .set('X-CSRF-Token', cust.csrf)
        .send({ pizzaId: pizza1.id, orderId: delivered.id, rating: 4, comment: 'Second' }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    // Subsequent duplicate attempt also returns 409
    const r3 = await request(app)
      .post('/api/v1/reviews')
      .set('Cookie', cust.cookies)
      .set('X-CSRF-Token', cust.csrf)
      .send({ pizzaId: pizza1.id, orderId: delivered.id, rating: 5 });
    expect(r3.status).toBe(409);

    // Direct repository E11000 normalization check
    const raceReviewRepo = {
      ...reviewRepo,
      findByUserOrderPizza: async () => null,
      create: reviewRepo.create.bind(reviewRepo),
    };
    const svc = new ReviewService(raceReviewRepo, orderRepo, catalogRepo);
    await expect(
      svc.createReview(cust.user.id, cust.user.fullName, {
        pizzaId: pizza1.id,
        orderId: delivered.id,
        rating: 5,
        comment: 'Race',
      }),
    ).rejects.toMatchObject({ code: 'REVIEW_ALREADY_EXISTS', statusCode: 409 });
  });

  it('enforces moderation visibility, aggregates, edit re-moderation, ownership, and pagination privacy', async () => {
    const admin = await createAndLoginUser({
      email: 'admin-mod@example.com',
      fullName: 'Admin',
      role: 'admin',
    });
    const { pizza1 } = await seedCatalog(admin.cookies, admin.csrf);
    const custA = await createAndLoginUser({ email: 'mod-a@example.com', fullName: 'Aarav' });
    const custB = await createAndLoginUser({ email: 'mod-b@example.com', fullName: 'Diya' });

    const ordA = await createOrderAndAdvance(
      custA.cookies,
      custA.csrf,
      admin.cookies,
      admin.csrf,
      pizza1.id,
      'Delivered',
    );
    const ordB = await createOrderAndAdvance(
      custB.cookies,
      custB.csrf,
      admin.cookies,
      admin.csrf,
      pizza1.id,
      'Delivered',
    );

    const revA = await request(app)
      .post('/api/v1/reviews')
      .set('Cookie', custA.cookies)
      .set('X-CSRF-Token', custA.csrf)
      .send({ pizzaId: pizza1.id, orderId: ordA.id, rating: 5, comment: 'Amazing crust' });
    expect(revA.status).toBe(201);
    const revAId = revA.body.review.id as string;

    const revB = await request(app)
      .post('/api/v1/reviews')
      .set('Cookie', custB.cookies)
      .set('X-CSRF-Token', custB.csrf)
      .send({ pizzaId: pizza1.id, orderId: ordB.id, rating: 2, comment: 'Too salty' });
    expect(revB.status).toBe(201);
    const revBId = revB.body.review.id as string;

    // Pending reviews are invisible publicly and excluded from aggregates
    let pubRes = await request(app).get(`/api/v1/reviews/pizza/${pizza1.id}?page=1&limit=10`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.reviews).toHaveLength(0);
    expect(pubRes.body.summary).toMatchObject({ averageRating: 0, reviewCount: 0 });

    // Customer cannot moderate or edit another user's review
    const custMod = await request(app)
      .patch(`/api/v1/admin/reviews/${revAId}/moderate`)
      .set('Cookie', custA.cookies)
      .set('X-CSRF-Token', custA.csrf)
      .send({ status: 'Approved' });
    expect(custMod.status).toBe(403);

    const custEditOther = await request(app)
      .patch(`/api/v1/reviews/${revAId}`)
      .set('Cookie', custB.cookies)
      .set('X-CSRF-Token', custB.csrf)
      .send({ rating: 1 });
    expect(custEditOther.status).toBe(403);

    // Admin approves revA (5) and rejects revB (2)
    const appRes = await request(app)
      .patch(`/api/v1/admin/reviews/${revAId}/moderate`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'Approved', moderationNote: 'Verified order' });
    expect(appRes.status).toBe(200);
    expect(appRes.body.review.status).toBe('Approved');

    const rejRes = await request(app)
      .patch(`/api/v1/admin/reviews/${revBId}/moderate`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'Rejected', moderationNote: 'Policy check' });
    expect(rejRes.status).toBe(200);

    // Public list shows ONLY Approved revA, with no private fields
    pubRes = await request(app).get(`/api/v1/reviews/pizza/${pizza1.id}?page=1&limit=1`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.reviews).toHaveLength(1);
    expect(pubRes.body.reviews[0]).toMatchObject({
      id: revAId,
      authorName: 'Aarav',
      rating: 5,
      comment: 'Amazing crust',
    });
    expect(pubRes.body.reviews[0].userId).toBeUndefined();
    expect(pubRes.body.reviews[0].orderId).toBeUndefined();
    expect(pubRes.body.reviews[0].moderationNote).toBeUndefined();
    expect(pubRes.body.summary).toMatchObject({
      averageRating: 5,
      reviewCount: 1,
      ratingBreakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
    });

    // Customer A edits their approved review -> resets to Pending and leaves public aggregates
    const editRes = await request(app)
      .patch(`/api/v1/reviews/${revAId}`)
      .set('Cookie', custA.cookies)
      .set('X-CSRF-Token', custA.csrf)
      .send({ rating: 4, comment: 'Updated: very good' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.review.status).toBe('Pending');

    pubRes = await request(app).get(`/api/v1/reviews/pizza/${pizza1.id}?page=1&limit=10`);
    expect(pubRes.body.reviews).toHaveLength(0);
    expect(pubRes.body.summary).toMatchObject({ averageRating: 0, reviewCount: 0 });
  });
});
