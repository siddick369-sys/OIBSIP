import crypto from 'node:crypto';
import { AppError } from '../../common/errors/AppError';
import { isDuplicateKeyOnField, isMongoDuplicateKeyError } from '../../common/errors/mongoErrors';
import type { CatalogRepository } from '../catalog/catalog.repository';
import type { IngredientEntity, PizzaEntity } from '../catalog/catalog.types';
import { InventoryService } from '../inventory/inventory.service';
import type { StockConsumptionItem } from '../inventory/inventory.types';
import { LoyaltyService } from '../loyalty/loyalty.service';
import type { OrderRepository } from './order.repository';
import {
  isValidOrderTransition,
  type CartQuote,
  type CreatedRazorpayOrder,
  type OrderEntity,
  type OrderIngredientSnapshot,
  type OrderItemSnapshot,
  type OrderStatus,
  type PaymentStatus,
  type RazorpayOrderCreator,
  type RazorpayPaymentVerifier,
  type RazorpayWebhookResult,
} from './order.types';
import type {
  CreateOrderInput,
  OrderItemInput,
  VerifyRazorpayTestPaymentInput,
} from './order.validators';

export const DELIVERY_FEE_INR = 49;
export const FREE_DELIVERY_THRESHOLD_INR = 499;
const MAX_ORDER_NUMBER_RETRIES = 3;

export function calculateDeliveryFeeInr(subtotalInr: number): number {
  if (subtotalInr <= 0) return 0;
  return subtotalInr >= FREE_DELIVERY_THRESHOLD_INR ? 0 : DELIVERY_FEE_INR;
}

export function computeRazorpaySignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  secret: string,
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
}

export function verifyRazorpaySignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string,
  secret: string,
): boolean {
  if (!secret) return false;
  const expected = computeRazorpaySignature(razorpayOrderId, razorpayPaymentId, secret);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(razorpaySignature, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export interface RazorpayWebhookPayload {
  event: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
        error_description?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
        amount?: number;
        currency?: string;
        status?: string;
      };
    };
  };
}

export class OrderService {
  constructor(
    private readonly orderRepo: OrderRepository,
    private readonly catalogRepo: CatalogRepository,
    private readonly paymentVerifier?: RazorpayPaymentVerifier,
    private readonly razorpayOrderCreator?: RazorpayOrderCreator,
  ) {}

  /**
   * Server-side cart quote & stock availability check.
   * Never mutates inventory or creates StockMovement records.
   */
  async quoteCart(items: OrderItemInput[]): Promise<CartQuote> {
    const snapshots = await this.buildOrderItemSnapshots(items);
    const subtotalInr = snapshots.reduce((sum, item) => sum + item.lineTotalInr, 0);
    const deliveryFeeInr = calculateDeliveryFeeInr(subtotalInr);
    const totalInr = subtotalInr + deliveryFeeInr;

    return {
      items: snapshots,
      subtotalInr,
      deliveryFeeInr,
      totalInr,
      currency: 'INR',
    };
  }

  /**
   * Creates an order with server-calculated prices & immutable item snapshots.
   * Idempotent per (userId, idempotencyKey).
   */
  async createOrder(userId: string, input: CreateOrderInput): Promise<OrderEntity> {
    if (input.idempotencyKey) {
      const existing = await this.orderRepo.findOrderByIdempotencyKey(
        userId,
        input.idempotencyKey,
      );
      if (existing) {
        return existing;
      }
    }

    const quote = await this.quoteCart(input.items);
    const now = new Date();

    for (let attempt = 0; attempt < MAX_ORDER_NUMBER_RETRIES; attempt += 1) {
      const orderNumber = this.generateOrderNumber(now);
      try {
        return await this.orderRepo.createOrder({
          orderNumber,
          userId,
          customerName: input.customerName,
          phone: input.phone,
          deliveryAddress: input.deliveryAddress,
          items: quote.items,
          subtotalInr: quote.subtotalInr,
          deliveryFeeInr: quote.deliveryFeeInr,
          totalInr: quote.totalInr,
          status: 'Pending Payment',
          statusHistory: [
            {
              status: 'Pending Payment',
              changedAt: now,
              changedBy: userId,
              note: 'Order created with server-verified pricing',
            },
          ],
          payment: {
            provider: 'Razorpay',
            mode: 'TEST',
            currency: 'INR',
            status: 'Pending',
            amountInr: quote.totalInr,
            razorpayOrderId: null,
            razorpayPaymentId: null,
            verifiedByBackend: false,
            verifiedAt: null,
          },
          inventoryDeducted: false,
          idempotencyKey: input.idempotencyKey ?? null,
        });
      } catch (err) {
        if (input.idempotencyKey && isDuplicateKeyOnField(err, 'idempotencyKey')) {
          const existing = await this.orderRepo.findOrderByIdempotencyKey(
            userId,
            input.idempotencyKey,
          );
          if (existing) {
            return existing;
          }
        }
        if (isDuplicateKeyOnField(err, 'orderNumber') && attempt < MAX_ORDER_NUMBER_RETRIES - 1) {
          continue;
        }
        if (isDuplicateKeyOnField(err, 'orderNumber')) {
          throw new AppError(
            'Unable to allocate unique order number; please retry',
            503,
            'ORDER_NUMBER_CONFLICT',
          );
        }
        throw err;
      }
    }

    throw new AppError(
      'Unable to allocate unique order number; please retry',
      503,
      'ORDER_NUMBER_CONFLICT',
    );
  }

  async listCustomerOrders(userId: string, limit = 20): Promise<OrderEntity[]> {
    return this.orderRepo.listOrdersByUser(userId, limit);
  }

  async getCustomerOrderById(orderId: string, userId: string): Promise<OrderEntity> {
    const order = await this.orderRepo.findOrderById(orderId);
    if (!order || order.userId !== userId) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    return order;
  }

  async listAdminOrders(filter?: {
    status?: OrderStatus;
    limit?: number;
  }): Promise<OrderEntity[]> {
    return this.orderRepo.listOrders(filter);
  }

  async getAdminOrderById(orderId: string): Promise<OrderEntity> {
    const order = await this.orderRepo.findOrderById(orderId);
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    return order;
  }

  async createRazorpayTestOrder(
    orderId: string,
    userId: string,
  ): Promise<{ order: OrderEntity; razorpayOrder: CreatedRazorpayOrder }> {
    const order = await this.orderRepo.findOrderById(orderId);
    if (!order || order.userId !== userId) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    if (order.status !== 'Pending Payment' || order.payment.status !== 'Pending') {
      throw new AppError(
        `Order in status "${order.status}" cannot create a Razorpay order`,
        409,
        'INVALID_ORDER_STATE',
      );
    }

    if (order.payment.mode !== 'TEST' || order.payment.currency !== 'INR') {
      throw new AppError('Only Razorpay TEST mode in INR is supported', 400, 'PAYMENT_MODE_INVALID');
    }

    const amountPaise = Math.round(order.totalInr * 100);

    // Idempotent return if a Razorpay TEST order was already created for this order
    if (order.payment.razorpayOrderId) {
      return {
        order,
        razorpayOrder: {
          razorpayOrderId: order.payment.razorpayOrderId,
          amountPaise,
          currency: 'INR',
          receipt: order.orderNumber,
          status: 'created',
          mode: 'TEST',
        },
      };
    }

    if (!this.razorpayOrderCreator) {
      throw new AppError(
        'Razorpay TEST order creation is not configured',
        503,
        'PAYMENT_GATEWAY_UNAVAILABLE',
      );
    }

    const razorpayOrder = await this.razorpayOrderCreator.createTestOrder({
      amountPaise,
      currency: 'INR',
      receipt: order.orderNumber,
      notes: {
        orderId: order.id,
        orderNumber: order.orderNumber,
        mode: 'TEST',
      },
    });

    try {
      const updated = await this.orderRepo.attachRazorpayOrderIdAtomically(
        order.id,
        razorpayOrder.razorpayOrderId,
      );
      if (updated) {
        return { order: updated, razorpayOrder };
      }
    } catch (err) {
      if (isDuplicateKeyOnField(err, 'razorpayOrderId')) {
        throw new AppError(
          'Razorpay order ID is already associated with another order',
          409,
          'RAZORPAY_ORDER_ID_CONFLICT',
        );
      }
      throw err;
    }

    // Handle concurrent attach race idempotently
    const latest = await this.orderRepo.findOrderById(order.id);
    if (latest && latest.status === 'Pending Payment' && latest.payment.razorpayOrderId) {
      return {
        order: latest,
        razorpayOrder: {
          razorpayOrderId: latest.payment.razorpayOrderId,
          amountPaise,
          currency: 'INR',
          receipt: latest.orderNumber,
          status: 'created',
          mode: 'TEST',
        },
      };
    }

    throw new AppError(
      'Order state changed while creating Razorpay order',
      409,
      'RAZORPAY_ORDER_ATTACH_CONFLICT',
    );
  }

  async attachRazorpayOrderId(orderId: string, razorpayOrderId: string): Promise<OrderEntity> {
    let updated: OrderEntity | null;
    try {
      updated = await this.orderRepo.attachRazorpayOrderIdAtomically(orderId, razorpayOrderId);
    } catch (err) {
      if (isDuplicateKeyOnField(err, 'razorpayOrderId')) {
        throw new AppError(
          'Razorpay order ID is already associated with another order',
          409,
          'RAZORPAY_ORDER_ID_CONFLICT',
        );
      }
      throw err;
    }
    if (!updated) {
      throw new AppError(
        'Order not found or Razorpay order ID already attached',
        409,
        'RAZORPAY_ORDER_ATTACH_CONFLICT',
      );
    }
    return updated;
  }

  /**
   * Verifies Razorpay TEST payment signature server-side, atomically transitions
   * order from 'Pending Payment' -> 'Received', and deducts ingredient inventory.
   */
  async verifyTestPayment(
    orderId: string,
    userId: string,
    input: VerifyRazorpayTestPaymentInput,
    razorpayTestSecret: string,
  ): Promise<OrderEntity> {
    const order = await this.orderRepo.findOrderById(orderId);
    if (!order || order.userId !== userId) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    // Idempotent replay check
    if (
      order.payment.verifiedByBackend &&
      order.payment.status === 'Paid (Test Mode)' &&
      order.payment.razorpayOrderId === input.razorpayOrderId &&
      order.payment.razorpayPaymentId === input.razorpayPaymentId
    ) {
      return order;
    }

    if (order.status !== 'Pending Payment' || order.payment.status !== 'Pending') {
      throw new AppError(
        `Order in status "${order.status}" cannot accept payment verification`,
        409,
        'INVALID_ORDER_STATE',
      );
    }

    if (!order.payment.razorpayOrderId || order.payment.razorpayOrderId !== input.razorpayOrderId) {
      throw new AppError('Razorpay order ID mismatch', 400, 'PAYMENT_ORDER_MISMATCH');
    }

    const isSignatureValid = verifyRazorpaySignature(
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature,
      razorpayTestSecret,
    );
    if (!isSignatureValid) {
      throw new AppError('Invalid Razorpay payment signature', 400, 'PAYMENT_SIGNATURE_INVALID');
    }

    // HMAC alone does not prove paid amount, INR currency, or capture status.
    // Server-to-server Razorpay retrieval is required (wired to live Razorpay TEST API in P6).
    if (!this.paymentVerifier) {
      throw new AppError(
        'Server-side Razorpay payment verification is not configured (deferred to P6)',
        503,
        'PAYMENT_VERIFIER_UNAVAILABLE',
      );
    }

    const gatewayPayment = await this.paymentVerifier.fetchTestPayment(
      input.razorpayOrderId,
      input.razorpayPaymentId,
    );

    if (
      gatewayPayment.razorpayOrderId !== order.payment.razorpayOrderId ||
      gatewayPayment.razorpayPaymentId !== input.razorpayPaymentId
    ) {
      throw new AppError('Gateway payment IDs do not match order', 400, 'PAYMENT_ORDER_MISMATCH');
    }

    if (gatewayPayment.mode && gatewayPayment.mode !== 'TEST') {
      throw new AppError('Non-TEST payment mode rejected', 400, 'PAYMENT_MODE_INVALID');
    }

    if (gatewayPayment.currency !== 'INR' || order.payment.currency !== 'INR') {
      throw new AppError(
        `Invalid payment currency "${gatewayPayment.currency}"; expected INR`,
        400,
        'PAYMENT_CURRENCY_MISMATCH',
      );
    }

    const expectedAmountPaise = Math.round(order.totalInr * 100);
    if (
      order.payment.amountInr !== order.totalInr ||
      gatewayPayment.amountPaise !== expectedAmountPaise
    ) {
      throw new AppError(
        `Payment amount mismatch (expected ${expectedAmountPaise} paise, got ${gatewayPayment.amountPaise} paise)`,
        400,
        'PAYMENT_AMOUNT_MISMATCH',
      );
    }

    if (gatewayPayment.status !== 'captured') {
      throw new AppError(
        `Payment is not captured (status: "${gatewayPayment.status}")`,
        409,
        'PAYMENT_NOT_CAPTURED',
      );
    }

    return this.finalizeCapturedPayment(
      order,
      input.razorpayOrderId,
      input.razorpayPaymentId,
      userId,
      'Razorpay TEST payment verified by server',
    );
  }

  async handleRazorpayWebhook(
    payload: RazorpayWebhookPayload,
    eventId?: string,
  ): Promise<RazorpayWebhookResult> {
    const eventType = payload.event;
    const paymentEntity = payload.payload?.payment?.entity;
    const orderEntity = payload.payload?.order?.entity;
    const razorpayOrderId = paymentEntity?.order_id ?? orderEntity?.id;
    const razorpayPaymentId = paymentEntity?.id;

    const dedupEventId =
      eventId && eventId.trim().length > 0
        ? eventId.trim()
        : `${eventType}:${razorpayOrderId ?? 'none'}:${razorpayPaymentId ?? 'none'}`;

    const claimed = await this.orderRepo.claimWebhookEvent(dedupEventId, eventType);
    if (!claimed) {
      return { received: true, processed: false, duplicate: true };
    }

    try {
      if (!razorpayOrderId) {
        return {
          received: true,
          processed: false,
          ignored: true,
          reason: 'Missing Razorpay order ID in webhook payload',
        };
      }

      const order = await this.orderRepo.findOrderByRazorpayOrderId(razorpayOrderId);
      if (!order) {
        return {
          received: true,
          processed: false,
          ignored: true,
          reason: 'Order not found for Razorpay order ID',
        };
      }

      if (eventType === 'payment.authorized') {
        return {
          received: true,
          processed: false,
          ignored: true,
          reason: 'Payment authorized only; waiting for captured status',
          orderId: order.id,
        };
      }

      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        if (order.payment.verifiedByBackend && order.payment.status === 'Paid (Test Mode)') {
          if (!razorpayPaymentId || order.payment.razorpayPaymentId === razorpayPaymentId) {
            return { received: true, processed: false, duplicate: true, orderId: order.id };
          }
          return {
            received: true,
            processed: false,
            ignored: true,
            reason: 'Order already paid with another payment ID',
            orderId: order.id,
          };
        }

        if (order.status !== 'Pending Payment' || order.payment.status !== 'Pending') {
          await this.safeRecordFinalizationFailure(
            order.id,
            `Delayed/out-of-order ${eventType} received while order in status "${order.status}"`,
            order.status,
            'razorpay-webhook',
          );
          return {
            received: true,
            processed: false,
            reconciliationRequired: true,
            reason: `Order in status "${order.status}" cannot be finalized`,
            orderId: order.id,
          };
        }

        if (!razorpayPaymentId) {
          return {
            received: true,
            processed: false,
            ignored: true,
            reason: 'Missing Razorpay payment ID in captured event',
            orderId: order.id,
          };
        }

        if (paymentEntity) {
          if (paymentEntity.status && paymentEntity.status !== 'captured') {
            return {
              received: true,
              processed: false,
              ignored: true,
              reason: `Payment status is "${paymentEntity.status}", not captured`,
              orderId: order.id,
            };
          }
          const expectedAmountPaise = Math.round(order.totalInr * 100);
          if (
            paymentEntity.currency !== 'INR' ||
            order.payment.currency !== 'INR' ||
            paymentEntity.amount !== expectedAmountPaise
          ) {
            await this.safeRecordFinalizationFailure(
              order.id,
              `Webhook amount/currency mismatch (expected ${expectedAmountPaise} INR, got ${String(paymentEntity.amount)} ${String(paymentEntity.currency)})`,
              order.status,
              'razorpay-webhook',
            );
            return {
              received: true,
              processed: false,
              reconciliationRequired: true,
              reason: 'Payment amount or currency mismatch',
              orderId: order.id,
            };
          }
        }

        try {
          await this.finalizeCapturedPayment(
            order,
            razorpayOrderId,
            razorpayPaymentId,
            'razorpay-webhook',
            `Razorpay TEST webhook (${eventType}) verified`,
          );
          return { received: true, processed: true, orderId: order.id };
        } catch (err) {
          if (err instanceof AppError && err.statusCode < 500) {
            return {
              received: true,
              processed: false,
              reconciliationRequired: true,
              reason: err.code,
              orderId: order.id,
            };
          }
          throw err;
        }
      }

      if (eventType === 'payment.failed') {
        if (order.status !== 'Pending Payment' || order.payment.status !== 'Pending') {
          return {
            received: true,
            processed: false,
            ignored: true,
            reason: `Ignored payment.failed for order in status "${order.status}"`,
            orderId: order.id,
          };
        }

        const updated = await this.orderRepo.transitionOrderStatusAtomically(
          order.id,
          'Pending Payment',
          'Failed',
          {
            status: 'Failed',
            changedAt: new Date(),
            changedBy: 'razorpay-webhook',
            note: 'Razorpay TEST payment failed via webhook',
          },
          { paymentStatus: 'Failed' },
        );

        if (!updated) {
          return {
            received: true,
            processed: false,
            ignored: true,
            reason: 'Order status changed concurrently',
            orderId: order.id,
          };
        }

        return { received: true, processed: true, orderId: order.id };
      }

      return {
        received: true,
        processed: false,
        ignored: true,
        reason: `Unhandled webhook event "${eventType}"`,
        orderId: order.id,
      };
    } catch (err) {
      await this.orderRepo.releaseWebhookEvent(dedupEventId).catch(() => undefined);
      throw err;
    }
  }

  private async finalizeCapturedPayment(
    order: OrderEntity,
    razorpayOrderId: string,
    razorpayPaymentId: string,
    actorId: string,
    historyNote: string,
  ): Promise<OrderEntity> {
    const consumption = this.extractConsumptionItems(order.items);
    const verifiedAt = new Date();

    try {
      return await this.orderRepo.withTransaction(
        async (txOrderRepo, txInventoryRepo, txLoyaltyRepo) => {
          const updatedOrder = await txOrderRepo.markPaymentVerifiedAtomically(
            order.id,
            razorpayOrderId,
            razorpayPaymentId,
            verifiedAt,
            {
              status: 'Received',
              changedAt: verifiedAt,
              changedBy: actorId,
              note: historyNote,
            },
          );

          if (!updatedOrder) {
            const latest = await txOrderRepo.findOrderById(order.id);
            if (
              latest &&
              latest.status === 'Received' &&
              latest.payment.verifiedByBackend &&
              latest.payment.status === 'Paid (Test Mode)' &&
              latest.payment.razorpayOrderId === razorpayOrderId &&
              latest.payment.razorpayPaymentId === razorpayPaymentId
            ) {
              return latest;
            }
            throw new AppError(
              'Order payment could not be verified atomically',
              409,
              'PAYMENT_VERIFICATION_CONFLICT',
            );
          }

          const inventoryService = new InventoryService(txInventoryRepo);
          await inventoryService.deductForOrder(order.id, consumption, actorId);

          const loyaltyService = new LoyaltyService(txLoyaltyRepo);
          await loyaltyService.awardForPaidOrder(updatedOrder, actorId);

          return updatedOrder;
        },
      );
    } catch (err) {
      if (isMongoDuplicateKeyError(err) && isDuplicateKeyOnField(err, 'razorpayPaymentId')) {
        throw new AppError(
          'Razorpay payment ID is already associated with another order',
          409,
          'PAYMENT_ID_CONFLICT',
        );
      }

      const errorReason = err instanceof Error ? err.message : 'Order finalization failed';
      await this.safeRecordFinalizationFailure(order.id, errorReason, order.status, actorId);
      throw err;
    }
  }

  private async safeRecordFinalizationFailure(
    orderId: string,
    errorMessage: string,
    currentStatus: OrderStatus,
    actorId: string,
  ): Promise<void> {
    try {
      await this.orderRepo.recordPaymentFinalizationFailure(orderId, errorMessage, {
        status: currentStatus,
        changedAt: new Date(),
        changedBy: actorId,
        note: `Payment captured/received but order finalization failed: ${errorMessage.slice(0, 200)}`,
      });
    } catch {
      // Best-effort reconciliation marker; never mask the primary error
    }
  }

  async transitionOrderStatus(
    orderId: string,
    nextStatus: OrderStatus,
    actorUserId: string,
    note = '',
  ): Promise<OrderEntity> {
    const order = await this.orderRepo.findOrderById(orderId);
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    if (!isValidOrderTransition(order.status, nextStatus)) {
      throw new AppError(
        `Invalid order status transition from "${order.status}" to "${nextStatus}"`,
        409,
        'INVALID_STATUS_TRANSITION',
      );
    }

    if (nextStatus === 'Received') {
      throw new AppError(
        'Transition to Received requires server-side payment verification',
        403,
        'PAYMENT_VERIFICATION_REQUIRED',
      );
    }

    const now = new Date();
    const shouldReverseInventory = nextStatus === 'Cancelled' && order.inventoryDeducted;
    let nextPaymentStatus: PaymentStatus | undefined;
    if (order.status === 'Pending Payment' && order.payment.status === 'Pending') {
      if (nextStatus === 'Failed') nextPaymentStatus = 'Failed';
      if (nextStatus === 'Cancelled') nextPaymentStatus = 'Cancelled';
    }
    // Note: Cancelling an already-paid order reverses inventory only; it does NOT mark payment as refunded.

    return this.orderRepo.withTransaction(
      async (txOrderRepo, txInventoryRepo, txLoyaltyRepo) => {
        const extraSet: { inventoryDeducted?: boolean; paymentStatus?: PaymentStatus } = {};
        if (shouldReverseInventory) extraSet.inventoryDeducted = false;
        if (nextPaymentStatus) extraSet.paymentStatus = nextPaymentStatus;

        const updated = await txOrderRepo.transitionOrderStatusAtomically(
          order.id,
          order.status,
          nextStatus,
          {
            status: nextStatus,
            changedAt: now,
            changedBy: actorUserId,
            note: note || `Transitioned to ${nextStatus}`,
          },
          Object.keys(extraSet).length > 0 ? extraSet : undefined,
        );

        if (!updated) {
          throw new AppError(
            'Order status changed concurrently; retry transition',
            409,
            'ORDER_STATUS_CONFLICT',
          );
        }

        if (shouldReverseInventory) {
          const inventoryService = new InventoryService(txInventoryRepo);
          const consumption = this.extractConsumptionItems(order.items);
          await inventoryService.reverseForOrder(
            order.id,
            consumption,
            actorUserId,
            note || `Order ${order.orderNumber} cancelled`,
          );
        }

        if (
          nextStatus === 'Cancelled' &&
          order.payment.verifiedByBackend &&
          order.payment.status === 'Paid (Test Mode)'
        ) {
          const loyaltyService = new LoyaltyService(txLoyaltyRepo);
          await loyaltyService.reverseForCancelledOrder(
            order,
            actorUserId,
            note || `Order ${order.orderNumber} cancelled`,
          );
        }

        return updated;
      },
    );
  }

  private async buildOrderItemSnapshots(items: OrderItemInput[]): Promise<OrderItemSnapshot[]> {
    const pizzaIds = Array.from(
      new Set(
        items
          .filter((i): i is Extract<OrderItemInput, { itemType: 'catalog' }> => i.itemType === 'catalog')
          .map((i) => i.pizzaId),
      ),
    );

    const customIngredientIds = new Set<string>();
    for (const item of items) {
      if (item.itemType === 'custom') {
        customIngredientIds.add(item.baseId);
        customIngredientIds.add(item.sauceId);
        customIngredientIds.add(item.cheeseId);
        for (const vegId of item.vegetableIds) {
          customIngredientIds.add(vegId);
        }
      }
    }

    const pizzas = await this.catalogRepo.findPizzasByIds(pizzaIds);
    const pizzaMap = new Map<string, PizzaEntity>(pizzas.map((p) => [p.id, p]));

    for (const pizza of pizzas) {
      for (const rec of pizza.recipeIngredients) {
        customIngredientIds.add(rec.ingredientId);
      }
    }

    const ingredients = await this.catalogRepo.findIngredientsByIds(
      Array.from(customIngredientIds),
    );
    const ingredientMap = new Map<string, IngredientEntity>(ingredients.map((i) => [i.id, i]));

    // Track cumulative ingredient demand across all items in the order
    const totalDemand = new Map<string, number>();
    const snapshots: OrderItemSnapshot[] = [];

    for (const item of items) {
      if (item.itemType === 'catalog') {
        const pizza = pizzaMap.get(item.pizzaId);
        if (!pizza || !pizza.isActive) {
          throw new AppError(
            `Pizza "${item.pizzaId}" is not available`,
            400,
            'PIZZA_UNAVAILABLE',
          );
        }

        const ingredientSnapshots: OrderIngredientSnapshot[] = pizza.recipeIngredients.map((rec) => {
          const ing = ingredientMap.get(rec.ingredientId);
          if (!ing || !ing.isActive) {
            throw new AppError(
              `Recipe ingredient "${rec.ingredientId}" for "${pizza.name}" is unavailable`,
              409,
              'INGREDIENT_UNAVAILABLE',
            );
          }
          totalDemand.set(ing.id, (totalDemand.get(ing.id) ?? 0) + rec.quantity * item.quantity);
          return {
            ingredientId: ing.id,
            name: ing.name,
            category: ing.category,
            unitPriceInr: ing.priceInr,
            quantityPerPizza: rec.quantity,
          };
        });

        snapshots.push({
          itemType: 'catalog',
          pizzaId: pizza.id,
          name: pizza.name,
          description: pizza.description,
          quantity: item.quantity,
          unitPriceInr: pizza.priceInr,
          lineTotalInr: pizza.priceInr * item.quantity,
          ingredientSnapshots,
        });
      } else {
        const base = this.requireActiveIngredient(ingredientMap, item.baseId, 'base');
        const sauce = this.requireActiveIngredient(ingredientMap, item.sauceId, 'sauce');
        const cheese = this.requireActiveIngredient(ingredientMap, item.cheeseId, 'cheese');
        const uniqueVegIds = Array.from(new Set(item.vegetableIds));
        const veggies = uniqueVegIds.map((vegId) =>
          this.requireActiveIngredient(ingredientMap, vegId, 'vegetable'),
        );

        const selected = [base, sauce, cheese, ...veggies];
        const unitPriceInr = selected.reduce((sum, ing) => sum + ing.priceInr, 0);

        // Custom pizza ingredients assume 1 portioned serving unit (`pcs`) per pizza.
        const ingredientSnapshots: OrderIngredientSnapshot[] = selected.map((ing) => {
          totalDemand.set(ing.id, (totalDemand.get(ing.id) ?? 0) + item.quantity);
          return {
            ingredientId: ing.id,
            name: ing.name,
            category: ing.category,
            unitPriceInr: ing.priceInr,
            quantityPerPizza: 1,
          };
        });

        const vegNames = veggies.map((v) => v.name).join(', ');
        const description = `${base.name} base, ${sauce.name}, ${cheese.name}${
          vegNames ? `, ${vegNames}` : ''
        }`;

        snapshots.push({
          itemType: 'custom',
          pizzaId: null,
          name: 'Custom Crafted Pizza',
          description,
          quantity: item.quantity,
          unitPriceInr,
          lineTotalInr: unitPriceInr * item.quantity,
          ingredientSnapshots,
        });
      }
    }

    // Verify cumulative stock availability against current inventory
    for (const [ingredientId, requiredQty] of totalDemand.entries()) {
      const ing = ingredientMap.get(ingredientId);
      if (!ing || ing.stockQuantity < requiredQty) {
        throw new AppError(
          `Insufficient stock for "${ing?.name ?? ingredientId}" (requested: ${requiredQty}, available: ${ing?.stockQuantity ?? 0})`,
          409,
          'INSUFFICIENT_STOCK',
        );
      }
    }

    return snapshots;
  }

  private requireActiveIngredient(
    map: Map<string, IngredientEntity>,
    id: string,
    expectedCategory: IngredientEntity['category'],
  ): IngredientEntity {
    const ing = map.get(id);
    if (!ing || !ing.isActive) {
      throw new AppError(`Ingredient "${id}" is not available`, 400, 'INGREDIENT_UNAVAILABLE');
    }
    if (ing.category !== expectedCategory) {
      throw new AppError(
        `Ingredient "${ing.name}" has category "${ing.category}", expected "${expectedCategory}"`,
        400,
        'INVALID_INGREDIENT_CATEGORY',
      );
    }
    return ing;
  }

  private extractConsumptionItems(items: OrderItemSnapshot[]): StockConsumptionItem[] {
    const result: StockConsumptionItem[] = [];
    for (const item of items) {
      for (const ing of item.ingredientSnapshots) {
        result.push({
          ingredientId: ing.ingredientId,
          quantity: ing.quantityPerPizza * item.quantity,
        });
      }
    }
    return result;
  }

  private generateOrderNumber(now: Date): string {
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `SC-${datePart}-${randPart}`;
  }
}
