import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { parseEnv } from '../src/config/env';
import { createLogger } from '../src/config/logger';
import { loadJwtKeys, type JwtKeyPair } from '../src/modules/auth/crypto/jwt';
import { hashPassword } from '../src/modules/auth/crypto/password';
import type { EmailService } from '../src/modules/auth/email.service';
import { InMemoryAuthRepository } from './helpers/inMemoryAuthRepo';
import {
  InMemoryBusinessStore,
  InMemoryCatalogRepository,
  InMemoryInventoryRepository,
  InMemoryOrderRepository,
} from './helpers/inMemoryBusinessRepo';

function extractCookie(setCookies: string[] | undefined, name: string): string | null {
  if (!setCookies) return null;
  for (const raw of setCookies) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

describe('P5 Express API — Foundation, Customer/Admin Routes, RBAC, Validation & Idempotency', () => {
  const config = parseEnv({
    NODE_ENV: 'test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_ISSUER: 'slicecraft-api',
    JWT_AUDIENCE: 'slicecraft-web',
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
  let keys: JwtKeyPair;
  let app: ReturnType<typeof createApp>;

  async function createAndLoginUser(opts: {
    email: string;
    fullName: string;
    role?: 'customer' | 'admin';
    isActive?: boolean;
    isEmailVerified?: boolean;
  }) {
    const password = 'StrongPassword!1';
    const passwordHash = await hashPassword(password);
    const user = await authRepo.createUser({
      email: opts.email,
      fullName: opts.fullName,
      passwordHash,
      role: opts.role ?? 'customer',
      isEmailVerified: opts.isEmailVerified ?? true,
      isActive: opts.isActive ?? true,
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
    return {
      user,
      cookies: setCookies,
      csrf,
    };
  }

  async function seedCatalog(adminCookies: string[], adminCsrf: string) {
    const catRes = await request(app)
      .post('/api/v1/admin/catalog/categories')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Artisan Classics',
        slug: 'artisan-classics',
        description: 'Wood-fired signatures',
        displayOrder: 1,
        isActive: true,
      });
    expect(catRes.status).toBe(201);
    const category = catRes.body.category;

    const baseRes = await request(app)
      .post('/api/v1/admin/catalog/ingredients')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Sourdough Crust',
        slug: 'sourdough-crust',
        category: 'base',
        priceInr: 120,
        unit: 'pcs',
        stockQuantity: 25,
        lowStockThreshold: 5,
        isActive: true,
      });
    expect(baseRes.status).toBe(201);

    const sauceRes = await request(app)
      .post('/api/v1/admin/catalog/ingredients')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'San Marzano Tomato',
        slug: 'san-marzano-tomato',
        category: 'sauce',
        priceInr: 60,
        unit: 'pcs',
        stockQuantity: 30,
        lowStockThreshold: 5,
        isActive: true,
      });
    expect(sauceRes.status).toBe(201);

    const cheeseRes = await request(app)
      .post('/api/v1/admin/catalog/ingredients')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Fior di Latte',
        slug: 'fior-di-latte',
        category: 'cheese',
        priceInr: 90,
        unit: 'pcs',
        stockQuantity: 4,
        lowStockThreshold: 5,
        isActive: true,
      });
    expect(cheeseRes.status).toBe(201);

    const pizzaRes = await request(app)
      .post('/api/v1/admin/catalog/pizzas')
      .set('Cookie', adminCookies)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Margherita Classica',
        slug: 'margherita-classica',
        description: 'San Marzano tomato, fior di latte, fresh basil.',
        categoryId: category.id,
        priceInr: 399,
        recipeIngredients: [
          { ingredientId: baseRes.body.ingredient.id, quantity: 1 },
          { ingredientId: sauceRes.body.ingredient.id, quantity: 1 },
          { ingredientId: cheeseRes.body.ingredient.id, quantity: 1 },
        ],
        isFeatured: true,
        isActive: true,
      });
    expect(pizzaRes.status).toBe(201);

    return {
      category,
      base: baseRes.body.ingredient,
      sauce: sauceRes.body.ingredient,
      cheese: cheeseRes.body.ingredient,
      pizza: pizzaRes.body.pizza,
    };
  }

  beforeEach(async () => {
    authRepo = new InMemoryAuthRepository();
    store = new InMemoryBusinessStore();
    catalogRepo = new InMemoryCatalogRepository(store);
    inventoryRepo = new InMemoryInventoryRepository(store);
    orderRepo = new InMemoryOrderRepository(store);
    keys = await loadJwtKeys(config);

    app = createApp({
      config,
      logger,
      checkDb: () => ({ isConnected: true, readyState: 1, status: 'connected' }),
      authDeps: { repo: authRepo, keys, emailService, disableRateLimit: true },
      businessDeps: { catalogRepo, inventoryRepo, orderRepo, disableRateLimit: true },
    });
  });

  it('enforces authentication (401) and admin RBAC (403) across protected routes', async () => {
    const unauthOrder = await request(app).get('/api/v1/orders');
    expect(unauthOrder.status).toBe(401);
    expect(unauthOrder.body.error.code).toBe('AUTH_TOKEN_MISSING');

    const unauthAdmin = await request(app).get('/api/v1/admin/orders');
    expect(unauthAdmin.status).toBe(401);

    const customer = await createAndLoginUser({
      email: 'cust1@example.in',
      fullName: 'Customer One',
      role: 'customer',
    });

    const forbiddenCatalog = await request(app)
      .post('/api/v1/admin/catalog/categories')
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrf)
      .send({ name: 'Sneaky', slug: 'sneaky' });
    expect(forbiddenCatalog.status).toBe(403);
    expect(forbiddenCatalog.body.error.code).toBe('FORBIDDEN_ROLE');

    const forbiddenInventory = await request(app)
      .get('/api/v1/admin/inventory/low-stock')
      .set('Cookie', customer.cookies);
    expect(forbiddenInventory.status).toBe(403);
    expect(forbiddenInventory.body.error.code).toBe('FORBIDDEN_ROLE');

    const forbiddenOrders = await request(app)
      .get('/api/v1/admin/orders')
      .set('Cookie', customer.cookies);
    expect(forbiddenOrders.status).toBe(403);
  });

  it('enforces CSRF protection on cookie-authenticated mutations', async () => {
    const admin = await createAndLoginUser({
      email: 'admin@example.in',
      fullName: 'Admin User',
      role: 'admin',
    });

    const missingCsrf = await request(app)
      .post('/api/v1/admin/catalog/categories')
      .set('Cookie', admin.cookies)
      .send({ name: 'Wood Fired', slug: 'wood-fired' });
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.error.code).toBe('CSRF_TOKEN_INVALID');

    const wrongOrigin = await request(app)
      .post('/api/v1/admin/catalog/categories')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .set('Origin', 'https://evil.example.com')
      .send({ name: 'Wood Fired', slug: 'wood-fired' });
    expect(wrongOrigin.status).toBe(403);
    expect(wrongOrigin.body.error.code).toBe('CORS_FORBIDDEN');

    const wrongReferer = await request(app)
      .post('/api/v1/admin/catalog/categories')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .set('Referer', 'https://evil.example.com/attack')
      .send({ name: 'Wood Fired', slug: 'wood-fired' });
    expect(wrongReferer.status).toBe(403);
    expect(wrongReferer.body.error.code).toBe('CSRF_ORIGIN_INVALID');
  });

  it('serves active-only public catalog and supports admin catalog CRUD + validation', async () => {
    const admin = await createAndLoginUser({
      email: 'admin@example.in',
      fullName: 'Admin User',
      role: 'admin',
    });
    const seeded = await seedCatalog(admin.cookies, admin.csrf);

    // Create an inactive category and verify public hides it while admin sees it
    const inactiveRes = await request(app)
      .post('/api/v1/admin/catalog/categories')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ name: 'Hidden', slug: 'hidden-cat', isActive: false });
    expect(inactiveRes.status).toBe(201);

    const publicCats = await request(app).get('/api/v1/catalog/categories');
    expect(publicCats.status).toBe(200);
    expect(publicCats.body.success).toBe(true);
    expect(publicCats.body.categories).toHaveLength(1);
    expect(publicCats.body.categories[0].slug).toBe('artisan-classics');

    const adminCats = await request(app)
      .get('/api/v1/admin/catalog/categories')
      .set('Cookie', admin.cookies);
    expect(adminCats.status).toBe(200);
    expect(adminCats.body.categories).toHaveLength(2);

    // Duplicate slug returns 409 DUPLICATE_SLUG
    const dupRes = await request(app)
      .post('/api/v1/admin/catalog/categories')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ name: 'Duplicate', slug: 'artisan-classics' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_SLUG');

    // Update ingredient rejects stockQuantity (strict Zod)
    const badUpdate = await request(app)
      .patch(`/api/v1/admin/catalog/ingredients/${seeded.base.id}`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ stockQuantity: 999 });
    expect(badUpdate.status).toBe(400);
    expect(badUpdate.body.error.code).toBe('VALIDATION_ERROR');

    // Public pizzas filter
    const publicPizzas = await request(app).get('/api/v1/catalog/pizzas?featured=true');
    expect(publicPizzas.status).toBe(200);
    expect(publicPizzas.body.pizzas).toHaveLength(1);
    expect(publicPizzas.body.pizzas[0].priceInr).toBe(399);
  });

  it('quotes cart, creates orders with server-calculated pricing, isolates customer ownership, and enforces idempotency', async () => {
    const admin = await createAndLoginUser({
      email: 'admin@example.in',
      fullName: 'Admin User',
      role: 'admin',
    });
    const seeded = await seedCatalog(admin.cookies, admin.csrf);

    const alice = await createAndLoginUser({
      email: 'alice@example.in',
      fullName: 'Alice',
    });
    const bob = await createAndLoginUser({
      email: 'bob@example.in',
      fullName: 'Bob',
    });

    // Rejects client-supplied price/total tampering
    const tamperedOrder = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrf)
      .send({
        customerName: 'Alice',
        phone: '9876543210',
        deliveryAddress: '221B Baker Street, Bengaluru',
        items: [{ itemType: 'catalog', pizzaId: seeded.pizza.id, quantity: 1 }],
        totalInr: 1,
        status: 'Delivered',
      });
    expect(tamperedOrder.status).toBe(400);
    expect(tamperedOrder.body.error.code).toBe('VALIDATION_ERROR');

    // Quote cart: 1x 399 = 399 + 49 delivery = 448 INR
    const quoteRes = await request(app)
      .post('/api/v1/orders/quote')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrf)
      .send({
        items: [{ itemType: 'catalog', pizzaId: seeded.pizza.id, quantity: 1 }],
      });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.quote.subtotalInr).toBe(399);
    expect(quoteRes.body.quote.deliveryFeeInr).toBe(49);
    expect(quoteRes.body.quote.totalInr).toBe(448);

    // Create order with idempotencyKey
    const orderPayload = {
      customerName: 'Alice',
      phone: '9876543210',
      deliveryAddress: '221B Baker Street, Bengaluru',
      items: [{ itemType: 'catalog', pizzaId: seeded.pizza.id, quantity: 1 }],
      idempotencyKey: 'order-idem-key-0001',
    };

    const create1 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrf)
      .send(orderPayload);
    expect(create1.status).toBe(201);
    expect(create1.body.order.totalInr).toBe(448);
    expect(create1.body.order.status).toBe('Pending Payment');

    const create2 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', alice.cookies)
      .set('X-CSRF-Token', alice.csrf)
      .send(orderPayload);
    expect(create2.status).toBe(201);
    expect(create2.body.order.id).toBe(create1.body.order.id);

    // Customer ownership isolation
    const bobList = await request(app).get('/api/v1/orders').set('Cookie', bob.cookies);
    expect(bobList.status).toBe(200);
    expect(bobList.body.orders).toHaveLength(0);

    const bobGetAliceOrder = await request(app)
      .get(`/api/v1/orders/${create1.body.order.id}`)
      .set('Cookie', bob.cookies);
    expect(bobGetAliceOrder.status).toBe(404);
    expect(bobGetAliceOrder.body.error.code).toBe('ORDER_NOT_FOUND');

    const aliceGetOwn = await request(app)
      .get(`/api/v1/orders/${create1.body.order.id}`)
      .set('Cookie', alice.cookies);
    expect(aliceGetOwn.status).toBe(200);
    expect(aliceGetOwn.body.order.id).toBe(create1.body.order.id);
  });

  it('supports admin inventory adjustments, idempotency conflict detection, movement history, and order status transitions', async () => {
    const admin = await createAndLoginUser({
      email: 'admin@example.in',
      fullName: 'Admin User',
      role: 'admin',
    });
    const seeded = await seedCatalog(admin.cookies, admin.csrf);

    // Low-stock alert should include cheese (stock 4 <= threshold 5)
    const lowStockRes = await request(app)
      .get('/api/v1/admin/inventory/low-stock')
      .set('Cookie', admin.cookies);
    expect(lowStockRes.status).toBe(200);
    expect(lowStockRes.body.alerts.some((a: { ingredientId: string }) => a.ingredientId === seeded.cheese.id)).toBe(
      true,
    );

    // Idempotent stock adjustment
    const adj1 = await request(app)
      .post('/api/v1/admin/inventory/adjustments')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        ingredientId: seeded.cheese.id,
        type: 'Restock',
        delta: 10,
        reason: 'Morning dairy delivery',
        idempotencyKey: 'restock-key-0001',
      });
    expect(adj1.status).toBe(201);
    expect(adj1.body.ingredient.stockQuantity).toBe(14);

    // Replay same key & params -> same movement
    const adjReplay = await request(app)
      .post('/api/v1/admin/inventory/adjustments')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        ingredientId: seeded.cheese.id,
        type: 'Restock',
        delta: 10,
        reason: 'Morning dairy delivery',
        idempotencyKey: 'restock-key-0001',
      });
    expect(adjReplay.status).toBe(201);
    expect(adjReplay.body.movement.id).toBe(adj1.body.movement.id);

    // Replay same key with different delta -> 409 IDEMPOTENCY_KEY_CONFLICT
    const adjConflict = await request(app)
      .post('/api/v1/admin/inventory/adjustments')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        ingredientId: seeded.cheese.id,
        type: 'Restock',
        delta: 20,
        reason: 'Morning dairy delivery',
        idempotencyKey: 'restock-key-0001',
      });
    expect(adjConflict.status).toBe(409);
    expect(adjConflict.body.error.code).toBe('IDEMPOTENCY_KEY_CONFLICT');

    // Insufficient stock deduction -> 409 INSUFFICIENT_STOCK
    const overDeduct = await request(app)
      .post('/api/v1/admin/inventory/adjustments')
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({
        ingredientId: seeded.cheese.id,
        type: 'Manual Adjustment',
        delta: -999,
        reason: 'Invalid deduction test',
      });
    expect(overDeduct.status).toBe(409);
    expect(overDeduct.body.error.code).toBe('INSUFFICIENT_STOCK');

    // Movement history
    const movementsRes = await request(app)
      .get(`/api/v1/admin/inventory/movements?ingredientId=${seeded.cheese.id}`)
      .set('Cookie', admin.cookies);
    expect(movementsRes.status).toBe(200);
    expect(movementsRes.body.movements).toHaveLength(1);

    // Admin order listing & status transition
    const customer = await createAndLoginUser({
      email: 'cust2@example.in',
      fullName: 'Customer Two',
    });
    const orderRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', customer.cookies)
      .set('X-CSRF-Token', customer.csrf)
      .send({
        customerName: 'Customer Two',
        phone: '9876543210',
        deliveryAddress: '100 MG Road, Bengaluru',
        items: [{ itemType: 'catalog', pizzaId: seeded.pizza.id, quantity: 1 }],
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.order.id;

    // Cannot skip Pending Payment -> Received via admin status endpoint
    const illegalReceived = await request(app)
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'Received', note: 'Bypass attempt' });
    expect(illegalReceived.status).toBe(403);
    expect(illegalReceived.body.error.code).toBe('PAYMENT_VERIFICATION_REQUIRED');

    // Valid Pending Payment -> Cancelled
    const cancelRes = await request(app)
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Cookie', admin.cookies)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'Cancelled', note: 'Customer requested cancellation' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.order.status).toBe('Cancelled');
    expect(cancelRes.body.order.payment.status).toBe('Cancelled');

    const adminOrdersRes = await request(app)
      .get('/api/v1/admin/orders?status=Cancelled')
      .set('Cookie', admin.cookies);
    expect(adminOrdersRes.status).toBe(200);
    expect(adminOrdersRes.body.orders).toHaveLength(1);
  });

  it('returns 400 INVALID_JSON on malformed JSON and 400 VALIDATION_ERROR on invalid params', async () => {
    const malformed = await request(app)
      .post('/api/v1/orders/quote')
      .set('Content-Type', 'application/json')
      .send('{"items": [');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_JSON');

    const admin = await createAndLoginUser({
      email: 'admin@example.in',
      fullName: 'Admin User',
      role: 'admin',
    });

    const invalidParam = await request(app)
      .get('/api/v1/admin/orders/bad$id')
      .set('Cookie', admin.cookies);
    expect(invalidParam.status).toBe(400);
    expect(invalidParam.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('enforces rate limiting (429 RATE_LIMITED) on repeated order creation when enabled', async () => {
    const rateLimitedApp = createApp({
      config,
      logger,
      authDeps: { repo: authRepo, keys, emailService, disableRateLimit: true },
      businessDeps: { catalogRepo, inventoryRepo, orderRepo, disableRateLimit: false },
    });

    const password = 'StrongPassword!1';
    const passwordHash = await hashPassword(password);
    await authRepo.createUser({
      email: 'rl@example.in',
      fullName: 'Rate Limit Tester',
      passwordHash,
      role: 'customer',
      isEmailVerified: true,
      isActive: true,
      isSuspended: false,
      passwordChangedAt: null,
      securityVersion: 1,
    });

    const loginRes = await request(rateLimitedApp)
      .post('/api/v1/auth/login')
      .send({ email: 'rl@example.in', password });
    const cookies = (loginRes.headers['set-cookie'] as string[] | undefined) ?? [];
    const csrf = extractCookie(cookies, 'sc_csrf')!;

    let got429 = false;
    for (let i = 0; i < 25; i += 1) {
      const res = await request(rateLimitedApp)
        .post('/api/v1/orders')
        .set('Cookie', cookies)
        .set('X-CSRF-Token', csrf)
        .send({});
      if (res.status === 429) {
        got429 = true;
        expect(res.body.error.code).toBe('RATE_LIMITED');
        break;
      }
    }
    expect(got429).toBe(true);
  });

  it('keys authenticated rate limits per user and rate-limits authenticated GET routes without blocking public catalog', async () => {
    const rateLimitedApp = createApp({
      config,
      logger,
      authDeps: { repo: authRepo, keys, emailService, disableRateLimit: true },
      businessDeps: { catalogRepo, inventoryRepo, orderRepo, disableRateLimit: false },
    });

    const loginWithEmail = async (email: string, role: 'customer' | 'admin' = 'customer') => {
      const password = 'StrongPassword!1';
      const passwordHash = await hashPassword(password);
      await authRepo.createUser({
        email,
        fullName: email,
        passwordHash,
        role,
        isEmailVerified: true,
        isActive: true,
        isSuspended: false,
        passwordChangedAt: null,
        securityVersion: 1,
      });
      const loginRes = await request(rateLimitedApp)
        .post('/api/v1/auth/login')
        .send({ email, password });
      const cookies = (loginRes.headers['set-cookie'] as string[] | undefined) ?? [];
      const csrf = extractCookie(cookies, 'sc_csrf')!;
      return { cookies, csrf };
    };

    const userA = await loginWithEmail('usera@example.in');
    const userB = await loginWithEmail('userb@example.in');

    // Exhaust userA's orderCreate bucket (max 20)
    for (let i = 0; i < 20; i += 1) {
      await request(rateLimitedApp)
        .post('/api/v1/orders')
        .set('Cookie', userA.cookies)
        .set('X-CSRF-Token', userA.csrf)
        .send({});
    }
    const userABlocked = await request(rateLimitedApp)
      .post('/api/v1/orders')
      .set('Cookie', userA.cookies)
      .set('X-CSRF-Token', userA.csrf)
      .send({});
    expect(userABlocked.status).toBe(429);
    expect(userABlocked.body.error.code).toBe('RATE_LIMITED');

    // userB from the same IP has an independent bucket
    const userBAllowed = await request(rateLimitedApp)
      .post('/api/v1/orders')
      .set('Cookie', userB.cookies)
      .set('X-CSRF-Token', userB.csrf)
      .send({});
    expect(userBAllowed.status).toBe(400);
    expect(userBAllowed.body.error.code).toBe('VALIDATION_ERROR');

    // Exhaust userA's authenticatedRead bucket (max 120) on customer GET /orders
    let readGot429 = false;
    for (let i = 0; i < 125; i += 1) {
      const res = await request(rateLimitedApp)
        .get('/api/v1/orders')
        .set('Cookie', userA.cookies);
      if (res.status === 429) {
        readGot429 = true;
        expect(res.body.error.code).toBe('RATE_LIMITED');
        break;
      }
    }
    expect(readGot429).toBe(true);

    // Public catalog read remains unaffected by userA's authenticatedRead exhaustion
    const publicCatalog = await request(rateLimitedApp).get('/api/v1/catalog/categories');
    expect(publicCatalog.status).toBe(200);

    // Admin GET routes also enforce authenticatedRead
    const admin = await loginWithEmail('adminrl@example.in', 'admin');
    let adminReadGot429 = false;
    for (let i = 0; i < 125; i += 1) {
      const res = await request(rateLimitedApp)
        .get('/api/v1/admin/inventory/low-stock')
        .set('Cookie', admin.cookies);
      if (res.status === 429) {
        adminReadGot429 = true;
        expect(res.body.error.code).toBe('RATE_LIMITED');
        break;
      }
    }
    expect(adminReadGot429).toBe(true);
  });

  it('returns 413 PAYLOAD_TOO_LARGE when JSON body exceeds 1mb limit', async () => {
    const oversized = JSON.stringify({ data: 'x'.repeat(1024 * 1024 + 128) });
    const res = await request(app)
      .post('/api/v1/orders/quote')
      .set('Content-Type', 'application/json')
      .send(oversized);
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('blocks unverified users from quoting or creating orders while preserving public catalog access', async () => {
    const unverified = await createAndLoginUser({
      email: 'unverified@example.in',
      fullName: 'Unverified Customer',
      isEmailVerified: false,
    });

    const publicRes = await request(app).get('/api/v1/catalog/pizzas');
    expect(publicRes.status).toBe(200);

    const quoteRes = await request(app)
      .post('/api/v1/orders/quote')
      .set('Cookie', unverified.cookies)
      .set('X-CSRF-Token', unverified.csrf)
      .send({ items: [] });
    expect(quoteRes.status).toBe(403);
    expect(quoteRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    const createRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', unverified.cookies)
      .set('X-CSRF-Token', unverified.csrf)
      .send({});
    expect(createRes.status).toBe(403);
    expect(createRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });
});
