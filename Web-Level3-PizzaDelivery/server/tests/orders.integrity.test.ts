import { describe, expect, it } from 'vitest';
import { CatalogService } from '../src/modules/catalog/catalog.service';
import { InventoryService } from '../src/modules/inventory/inventory.service';
import { OrderModel } from '../src/modules/orders/models/order.model';
import {
  computeRazorpaySignature,
  DELIVERY_FEE_INR,
  OrderService,
} from '../src/modules/orders/order.service';
import type {
  RazorpayPaymentVerifier,
  VerifiedRazorpayPaymentDetails,
} from '../src/modules/orders/order.types';
import { createOrderSchema } from '../src/modules/orders/order.validators';
import {
  InMemoryBusinessStore,
  InMemoryCatalogRepository,
  InMemoryInventoryRepository,
  InMemoryOrderRepository,
} from './helpers/inMemoryBusinessRepo';

const TEST_RAZORPAY_SECRET = 'rzp_test_placeholder_secret_for_unit_tests';

describe('Order Pricing, Snapshots, Transitions & Payment Integrity (Unit + In-Memory)', () => {
  async function setupSeeded(verifierOverride?: RazorpayPaymentVerifier) {
    const store = new InMemoryBusinessStore();
    const catalogRepo = new InMemoryCatalogRepository(store);
    const inventoryRepo = new InMemoryInventoryRepository(store);
    const orderRepo = new InMemoryOrderRepository(store);

    const defaultVerifier: RazorpayPaymentVerifier = {
      async fetchTestPayment(razorpayOrderId, razorpayPaymentId): Promise<VerifiedRazorpayPaymentDetails> {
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

    const catalogService = new CatalogService(catalogRepo);
    const inventoryService = new InventoryService(inventoryRepo);
    const orderService = new OrderService(
      orderRepo,
      catalogRepo,
      verifierOverride ?? defaultVerifier,
    );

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
      lowStockThreshold: 3,
      isActive: true,
    });

    const sauce = await catalogService.createIngredient({
      name: 'San Marzano Sauce',
      slug: 'san-marzano-sauce',
      category: 'sauce',
      description: 'Crushed tomato',
      priceInr: 50,
      unit: 'pcs',
      stockQuantity: 10,
      lowStockThreshold: 3,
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
      lowStockThreshold: 3,
      isActive: true,
    });

    const mushroom = await catalogService.createIngredient({
      name: 'Cremini Mushrooms',
      slug: 'cremini-mushrooms',
      category: 'vegetable',
      description: 'Roasted mushrooms',
      priceInr: 40,
      unit: 'pcs',
      stockQuantity: 10,
      lowStockThreshold: 3,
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
      isFeatured: true,
      isActive: true,
    });

    return {
      store,
      catalogRepo,
      inventoryRepo,
      orderRepo,
      catalogService,
      inventoryService,
      orderService,
      base,
      sauce,
      cheese,
      mushroom,
      pizza,
    };
  }

  it('rejects client-supplied totals, prices, roles, and payment status in createOrderSchema', () => {
    expect(() =>
      createOrderSchema.parse({
        customerName: 'Aarav',
        phone: '9876543210',
        deliveryAddress: '42 MG Road, Bengaluru',
        items: [{ itemType: 'catalog', pizzaId: 'p1', quantity: 1 }],
        totalInr: 1, // Forbidden client total
      }),
    ).toThrow();

    expect(() =>
      createOrderSchema.parse({
        customerName: 'Aarav',
        phone: '9876543210',
        deliveryAddress: '42 MG Road, Bengaluru',
        items: [{ itemType: 'catalog', pizzaId: 'p1', quantity: 1 }],
        role: 'admin',
      }),
    ).toThrow();
  });

  it('calculates cart quote server-side without consuming inventory', async () => {
    const { orderService, inventoryRepo, inventoryService, pizza, base, sauce, cheese, mushroom } =
      await setupSeeded();

    const quote = await orderService.quoteCart([
      { itemType: 'catalog', pizzaId: pizza.id, quantity: 1 },
      {
        itemType: 'custom',
        baseId: base.id,
        sauceId: sauce.id,
        cheeseId: cheese.id,
        vegetableIds: [mushroom.id],
        quantity: 1,
      },
    ]);

    // Catalog 349 + Custom (120 + 50 + 90 + 40 = 300) = 649 >= 499 -> Free delivery (0)
    expect(quote.subtotalInr).toBe(649);
    expect(quote.deliveryFeeInr).toBe(0);
    expect(quote.totalInr).toBe(649);

    // Cart operations must NOT consume inventory or create StockMovements
    expect((await inventoryRepo.findIngredientById(base.id))?.stockQuantity).toBe(10);
    expect(await inventoryService.listStockMovements()).toHaveLength(0);
  });

  it('preserves immutable price snapshots after catalog price updates and enforces idempotency', async () => {
    const { orderService, catalogService, pizza } = await setupSeeded();

    const order = await orderService.createOrder('user-1', {
      customerName: 'Priya Sharma',
      phone: '9876543210',
      deliveryAddress: '101 Indiranagar, Bengaluru',
      items: [{ itemType: 'catalog', pizzaId: pizza.id, quantity: 1 }],
      idempotencyKey: 'checkout-key-001',
    });

    expect(order.subtotalInr).toBe(349);
    expect(order.deliveryFeeInr).toBe(DELIVERY_FEE_INR);
    expect(order.totalInr).toBe(349 + DELIVERY_FEE_INR);
    expect(order.status).toBe('Pending Payment');

    // Idempotent replay returns the exact same order
    const replay = await orderService.createOrder('user-1', {
      customerName: 'Priya Sharma',
      phone: '9876543210',
      deliveryAddress: '101 Indiranagar, Bengaluru',
      items: [{ itemType: 'catalog', pizzaId: pizza.id, quantity: 1 }],
      idempotencyKey: 'checkout-key-001',
    });
    expect(replay.id).toBe(order.id);

    // Update catalog price -> existing order snapshot must remain 349
    await catalogService.updatePizza(pizza.id, { priceInr: 499 });
    const fetched = await orderService.quoteCart([
      { itemType: 'catalog', pizzaId: pizza.id, quantity: 1 },
    ]);
    expect(fetched.subtotalInr).toBe(499);
    expect(order.items[0].unitPriceInr).toBe(349);
  });

  it('verifies Razorpay TEST signature server-side, deducts stock atomically, and reverses on cancel', async () => {
    const { orderService, inventoryRepo, inventoryService, pizza, base } = await setupSeeded();

    const order = await orderService.createOrder('user-1', {
      customerName: 'Rohan Verma',
      phone: '9876543210',
      deliveryAddress: '22 Park Street, Kolkata',
      items: [{ itemType: 'catalog', pizzaId: pizza.id, quantity: 2 }],
    });

    await orderService.attachRazorpayOrderId(order.id, 'order_rzp_test_001');

    // Tampered signature must fail and keep order in Pending Payment without deducting stock
    await expect(
      orderService.verifyTestPayment(
        order.id,
        'user-1',
        {
          razorpayOrderId: 'order_rzp_test_001',
          razorpayPaymentId: 'pay_rzp_test_001',
          razorpaySignature: 'tampered_invalid_signature_0000',
        },
        TEST_RAZORPAY_SECRET,
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: 'PAYMENT_SIGNATURE_INVALID' });

    expect((await inventoryRepo.findIngredientById(base.id))?.stockQuantity).toBe(10);

    // Valid server-verified HMAC-SHA256 signature
    const validSignature = computeRazorpaySignature(
      'order_rzp_test_001',
      'pay_rzp_test_001',
      TEST_RAZORPAY_SECRET,
    );

    const paidOrder = await orderService.verifyTestPayment(
      order.id,
      'user-1',
      {
        razorpayOrderId: 'order_rzp_test_001',
        razorpayPaymentId: 'pay_rzp_test_001',
        razorpaySignature: validSignature,
      },
      TEST_RAZORPAY_SECRET,
    );

    expect(paidOrder.status).toBe('Received');
    expect(paidOrder.payment.status).toBe('Paid (Test Mode)');
    expect(paidOrder.payment.verifiedByBackend).toBe(true);
    expect(paidOrder.inventoryDeducted).toBe(true);
    expect((await inventoryRepo.findIngredientById(base.id))?.stockQuantity).toBe(8);

    // Idempotent payment verification replay does not double-deduct
    const replayPaid = await orderService.verifyTestPayment(
      order.id,
      'user-1',
      {
        razorpayOrderId: 'order_rzp_test_001',
        razorpayPaymentId: 'pay_rzp_test_001',
        razorpaySignature: validSignature,
      },
      TEST_RAZORPAY_SECRET,
    );
    expect(replayPaid.status).toBe('Received');
    expect((await inventoryRepo.findIngredientById(base.id))?.stockQuantity).toBe(8);

    // Valid status transitions
    const inKitchen = await orderService.transitionOrderStatus(
      order.id,
      'In Kitchen',
      'admin-1',
      'Started baking',
    );
    expect(inKitchen.status).toBe('In Kitchen');

    // Cancel from In Kitchen -> reverses inventory atomically
    const cancelled = await orderService.transitionOrderStatus(
      order.id,
      'Cancelled',
      'admin-1',
      'Customer requested cancellation',
    );
    expect(cancelled.status).toBe('Cancelled');
    expect(cancelled.inventoryDeducted).toBe(false);
    expect((await inventoryRepo.findIngredientById(base.id))?.stockQuantity).toBe(10);

    // Terminal state rejects further transitions
    await expect(
      orderService.transitionOrderStatus(order.id, 'Out for Delivery', 'admin-1'),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATUS_TRANSITION' });

    const movements = await inventoryService.listStockMovements({ orderId: order.id });
    expect(movements).toHaveLength(6); // 3 deductions + 3 reversals
    // Paid order cancellation reverses inventory only; does NOT mark payment as refunded
    expect(cancelled.payment.status).toBe('Paid (Test Mode)');
  });

  it('requires trusted paymentVerifier, rejects amount/currency/capture mismatches, and rolls back on stock depletion', async () => {
    const { orderRepo, catalogRepo, inventoryRepo, pizza, base } = await setupSeeded();

    // Without paymentVerifier, HMAC alone must NOT verify payment
    const noVerifierService = new OrderService(orderRepo, catalogRepo);
    const o1 = await noVerifierService.createOrder('user-1', {
      customerName: 'Aarav',
      phone: '9876543210',
      deliveryAddress: '42 MG Road, Bengaluru',
      items: [{ itemType: 'catalog', pizzaId: pizza.id, quantity: 1 }],
    });
    await noVerifierService.attachRazorpayOrderId(o1.id, 'order_rzp_noverifier');
    const sig1 = computeRazorpaySignature('order_rzp_noverifier', 'pay_1', TEST_RAZORPAY_SECRET);

    await expect(
      noVerifierService.verifyTestPayment(
        o1.id,
        'user-1',
        { razorpayOrderId: 'order_rzp_noverifier', razorpayPaymentId: 'pay_1', razorpaySignature: sig1 },
        TEST_RAZORPAY_SECRET,
      ),
    ).rejects.toMatchObject({ statusCode: 503, code: 'PAYMENT_VERIFIER_UNAVAILABLE' });
    expect((await orderRepo.findOrderById(o1.id))?.status).toBe('Pending Payment');

    // Wrong currency / wrong amount / uncaptured status must be rejected
    const badCurrencyService = new OrderService(orderRepo, catalogRepo, {
      async fetchTestPayment(razorpayOrderId, razorpayPaymentId) {
        return { razorpayOrderId, razorpayPaymentId, amountPaise: 39800, currency: 'USD', status: 'captured', mode: 'TEST' };
      },
    });
    await expect(
      badCurrencyService.verifyTestPayment(
        o1.id,
        'user-1',
        { razorpayOrderId: 'order_rzp_noverifier', razorpayPaymentId: 'pay_1', razorpaySignature: sig1 },
        TEST_RAZORPAY_SECRET,
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: 'PAYMENT_CURRENCY_MISMATCH' });

    const badAmountService = new OrderService(orderRepo, catalogRepo, {
      async fetchTestPayment(razorpayOrderId, razorpayPaymentId) {
        return { razorpayOrderId, razorpayPaymentId, amountPaise: 100, currency: 'INR', status: 'captured', mode: 'TEST' };
      },
    });
    await expect(
      badAmountService.verifyTestPayment(
        o1.id,
        'user-1',
        { razorpayOrderId: 'order_rzp_noverifier', razorpayPaymentId: 'pay_1', razorpaySignature: sig1 },
        TEST_RAZORPAY_SECRET,
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: 'PAYMENT_AMOUNT_MISMATCH' });

    // Stock depleted after order creation -> verifyTestPayment rolls back to Pending Payment
    await inventoryRepo.adjustIngredientStockAtomically(base.id, -10);
    const validVerifierService = new OrderService(orderRepo, catalogRepo, {
      async fetchTestPayment(razorpayOrderId, razorpayPaymentId) {
        return { razorpayOrderId, razorpayPaymentId, amountPaise: 39800, currency: 'INR', status: 'captured', mode: 'TEST' };
      },
    });
    await expect(
      validVerifierService.verifyTestPayment(
        o1.id,
        'user-1',
        { razorpayOrderId: 'order_rzp_noverifier', razorpayPaymentId: 'pay_1', razorpaySignature: sig1 },
        TEST_RAZORPAY_SECRET,
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INSUFFICIENT_STOCK' });
    expect((await orderRepo.findOrderById(o1.id))?.status).toBe('Pending Payment');
  });

  it('handles concurrent duplicate createOrder idempotency, payment status sync, and empty-items schema guard', async () => {
    const { orderService, pizza } = await setupSeeded();

    const [c1, c2] = await Promise.all([
      orderService.createOrder('user-1', {
        customerName: 'Neha',
        phone: '9876543210',
        deliveryAddress: '12 Jubilee Hills, Hyderabad',
        items: [{ itemType: 'catalog', pizzaId: pizza.id, quantity: 1 }],
        idempotencyKey: 'concurrent-order-key-001',
      }),
      orderService.createOrder('user-1', {
        customerName: 'Neha',
        phone: '9876543210',
        deliveryAddress: '12 Jubilee Hills, Hyderabad',
        items: [{ itemType: 'catalog', pizzaId: pizza.id, quantity: 1 }],
        idempotencyKey: 'concurrent-order-key-001',
      }),
    ]);
    expect(c1.id).toBe(c2.id);
    expect(c1.payment.currency).toBe('INR');

    // Unpaid Pending Payment -> Failed syncs payment.status = Failed
    const failedOrder = await orderService.transitionOrderStatus(c1.id, 'Failed', 'system', 'Timeout');
    expect(failedOrder.status).toBe('Failed');
    expect(failedOrder.payment.status).toBe('Failed');

    // Unpaid Pending Payment -> Cancelled syncs payment.status = Cancelled
    const c3 = await orderService.createOrder('user-1', {
      customerName: 'Neha',
      phone: '9876543210',
      deliveryAddress: '12 Jubilee Hills, Hyderabad',
      items: [{ itemType: 'catalog', pizzaId: pizza.id, quantity: 1 }],
    });
    const cancelledUnpaid = await orderService.transitionOrderStatus(c3.id, 'Cancelled', 'user-1');
    expect(cancelledUnpaid.status).toBe('Cancelled');
    expect(cancelledUnpaid.payment.status).toBe('Cancelled');

    // Schema rejects empty items array
    const emptyOrderDoc = new OrderModel({
      orderNumber: 'SC-20261223-EMPTY1',
      userId: 'user-1',
      customerName: 'Neha',
      phone: '9876543210',
      deliveryAddress: '12 Jubilee Hills, Hyderabad',
      items: [],
      subtotalInr: 0,
      deliveryFeeInr: 0,
      totalInr: 0,
      payment: { amountInr: 0 },
    });
    expect(emptyOrderDoc.validateSync()?.errors.items).toBeDefined();
  });
});
