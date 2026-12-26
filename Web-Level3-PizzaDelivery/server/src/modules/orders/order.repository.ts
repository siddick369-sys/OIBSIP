import mongoose, { type ClientSession } from 'mongoose';
import { isMongoDuplicateKeyError } from '../../common/errors/mongoErrors';
import {
  MongooseInventoryRepository,
  type InventoryRepository,
} from '../inventory/inventory.repository';
import {
  MongooseLoyaltyRepository,
  type LoyaltyRepository,
} from '../loyalty/loyalty.repository';
import type {
  OrderEntity,
  OrderPaymentSnapshot,
  OrderStatus,
  OrderStatusHistoryEntry,
  PaymentStatus,
} from './order.types';
import { OrderModel } from './models/order.model';
import { WebhookEventModel } from './models/webhookEvent.model';

export interface OrderRepository {
  createOrder(input: Omit<OrderEntity, 'id' | 'createdAt' | 'updatedAt'>): Promise<OrderEntity>;
  findOrderById(orderId: string): Promise<OrderEntity | null>;
  findOrderByIdempotencyKey(userId: string, idempotencyKey: string): Promise<OrderEntity | null>;
  findOrderByRazorpayOrderId(razorpayOrderId: string): Promise<OrderEntity | null>;
  listOrdersByUser(userId: string, limit?: number): Promise<OrderEntity[]>;
  listOrders(filter?: { status?: OrderStatus; limit?: number }): Promise<OrderEntity[]>;

  attachRazorpayOrderIdAtomically(
    orderId: string,
    razorpayOrderId: string,
  ): Promise<OrderEntity | null>;

  markPaymentVerifiedAtomically(
    orderId: string,
    razorpayOrderId: string,
    razorpayPaymentId: string,
    verifiedAt: Date,
    historyEntry: OrderStatusHistoryEntry,
  ): Promise<OrderEntity | null>;

  transitionOrderStatusAtomically(
    orderId: string,
    expectedStatus: OrderStatus,
    nextStatus: OrderStatus,
    historyEntry: OrderStatusHistoryEntry,
    extraSet?: Partial<{
      payment: OrderPaymentSnapshot;
      paymentStatus: PaymentStatus;
      inventoryDeducted: boolean;
    }>,
  ): Promise<OrderEntity | null>;

  recordPaymentFinalizationFailure(
    orderId: string,
    errorMessage: string,
    historyEntry: OrderStatusHistoryEntry,
  ): Promise<OrderEntity | null>;

  claimWebhookEvent(eventId: string, eventType: string): Promise<boolean>;
  releaseWebhookEvent(eventId: string): Promise<void>;

  withTransaction<T>(
    fn: (
      txOrderRepo: OrderRepository,
      txInventoryRepo: InventoryRepository,
      txLoyaltyRepo: LoyaltyRepository,
    ) => Promise<T>,
  ): Promise<T>;
}

function mapOrder(doc: {
  _id: unknown;
  orderNumber: string;
  userId: string;
  customerName: string;
  phone: string;
  deliveryAddress: string;
  items: OrderEntity['items'];
  subtotalInr: number;
  deliveryFeeInr: number;
  totalInr: number;
  status: OrderStatus;
  statusHistory: OrderStatusHistoryEntry[];
  payment: OrderPaymentSnapshot;
  inventoryDeducted: boolean;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
}): OrderEntity {
  return {
    id: String(doc._id),
    orderNumber: doc.orderNumber,
    userId: doc.userId,
    customerName: doc.customerName,
    phone: doc.phone,
    deliveryAddress: doc.deliveryAddress,
    items: doc.items.map((item) => ({
      itemType: item.itemType,
      pizzaId: item.pizzaId,
      name: item.name,
      description: item.description,
      quantity: item.quantity,
      unitPriceInr: item.unitPriceInr,
      lineTotalInr: item.lineTotalInr,
      ingredientSnapshots: item.ingredientSnapshots.map((ing) => ({
        ingredientId: ing.ingredientId,
        name: ing.name,
        category: ing.category,
        unitPriceInr: ing.unitPriceInr,
        quantityPerPizza: ing.quantityPerPizza,
      })),
    })),
    subtotalInr: doc.subtotalInr,
    deliveryFeeInr: doc.deliveryFeeInr,
    totalInr: doc.totalInr,
    status: doc.status,
    statusHistory: doc.statusHistory.map((entry) => ({
      status: entry.status,
      changedAt: entry.changedAt,
      changedBy: entry.changedBy,
      note: entry.note,
    })),
    payment: {
      provider: doc.payment.provider,
      mode: doc.payment.mode,
      currency: doc.payment.currency ?? 'INR',
      status: doc.payment.status,
      amountInr: doc.payment.amountInr,
      razorpayOrderId: doc.payment.razorpayOrderId,
      razorpayPaymentId: doc.payment.razorpayPaymentId,
      verifiedByBackend: doc.payment.verifiedByBackend,
      verifiedAt: doc.payment.verifiedAt,
      needsReconciliation: doc.payment.needsReconciliation ?? false,
      finalizationError: doc.payment.finalizationError ?? null,
    },
    inventoryDeducted: doc.inventoryDeducted,
    idempotencyKey: doc.idempotencyKey,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongooseOrderRepository implements OrderRepository {
  constructor(private readonly session: ClientSession | null = null) {}

  async createOrder(
    input: Omit<OrderEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<OrderEntity> {
    const [doc] = await OrderModel.create([input], { session: this.session ?? undefined });
    return mapOrder(doc);
  }

  async findOrderById(orderId: string): Promise<OrderEntity | null> {
    const doc = await OrderModel.findById(orderId).session(this.session).lean();
    return doc ? mapOrder(doc) : null;
  }

  async findOrderByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
  ): Promise<OrderEntity | null> {
    const doc = await OrderModel.findOne({ userId, idempotencyKey })
      .session(this.session)
      .lean();
    return doc ? mapOrder(doc) : null;
  }

  async findOrderByRazorpayOrderId(razorpayOrderId: string): Promise<OrderEntity | null> {
    const doc = await OrderModel.findOne({ 'payment.razorpayOrderId': razorpayOrderId })
      .session(this.session)
      .lean();
    return doc ? mapOrder(doc) : null;
  }

  async listOrdersByUser(userId: string, limit = 50): Promise<OrderEntity[]> {
    const bounded = Math.min(Math.max(limit, 1), 200);
    const docs = await OrderModel.find({ userId })
      .sort({ createdAt: -1 })
      .limit(bounded)
      .session(this.session)
      .lean();
    return docs.map(mapOrder);
  }

  async listOrders(filter?: { status?: OrderStatus; limit?: number }): Promise<OrderEntity[]> {
    const query: Record<string, unknown> = {};
    if (filter?.status) query.status = filter.status;
    const bounded = Math.min(Math.max(filter?.limit ?? 50, 1), 200);
    const docs = await OrderModel.find(query)
      .sort({ createdAt: -1 })
      .limit(bounded)
      .session(this.session)
      .lean();
    return docs.map(mapOrder);
  }

  async attachRazorpayOrderIdAtomically(
    orderId: string,
    razorpayOrderId: string,
  ): Promise<OrderEntity | null> {
    const doc = await OrderModel.findOneAndUpdate(
      { _id: orderId, status: 'Pending Payment', 'payment.razorpayOrderId': null },
      { $set: { 'payment.razorpayOrderId': razorpayOrderId } },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapOrder(doc) : null;
  }

  async markPaymentVerifiedAtomically(
    orderId: string,
    razorpayOrderId: string,
    razorpayPaymentId: string,
    verifiedAt: Date,
    historyEntry: OrderStatusHistoryEntry,
  ): Promise<OrderEntity | null> {
    const doc = await OrderModel.findOneAndUpdate(
      {
        _id: orderId,
        status: 'Pending Payment',
        'payment.status': 'Pending',
        'payment.razorpayOrderId': razorpayOrderId,
      },
      {
        $set: {
          status: 'Received',
          inventoryDeducted: true,
          'payment.status': 'Paid (Test Mode)',
          'payment.razorpayPaymentId': razorpayPaymentId,
          'payment.verifiedByBackend': true,
          'payment.verifiedAt': verifiedAt,
        },
        $push: { statusHistory: historyEntry },
      },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapOrder(doc) : null;
  }

  async transitionOrderStatusAtomically(
    orderId: string,
    expectedStatus: OrderStatus,
    nextStatus: OrderStatus,
    historyEntry: OrderStatusHistoryEntry,
    extraSet?: Partial<{
      payment: OrderPaymentSnapshot;
      paymentStatus: PaymentStatus;
      inventoryDeducted: boolean;
    }>,
  ): Promise<OrderEntity | null> {
    const setPayload: Record<string, unknown> = { status: nextStatus };
    if (extraSet?.payment) setPayload.payment = extraSet.payment;
    if (extraSet?.paymentStatus) setPayload['payment.status'] = extraSet.paymentStatus;
    if (typeof extraSet?.inventoryDeducted === 'boolean') {
      setPayload.inventoryDeducted = extraSet.inventoryDeducted;
    }

    const doc = await OrderModel.findOneAndUpdate(
      { _id: orderId, status: expectedStatus },
      {
        $set: setPayload,
        $push: { statusHistory: historyEntry },
      },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapOrder(doc) : null;
  }

  async recordPaymentFinalizationFailure(
    orderId: string,
    errorMessage: string,
    historyEntry: OrderStatusHistoryEntry,
  ): Promise<OrderEntity | null> {
    const doc = await OrderModel.findOneAndUpdate(
      { _id: orderId },
      {
        $set: {
          'payment.needsReconciliation': true,
          'payment.finalizationError': errorMessage.slice(0, 300),
        },
        $push: { statusHistory: historyEntry },
      },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapOrder(doc) : null;
  }

  async claimWebhookEvent(eventId: string, eventType: string): Promise<boolean> {
    try {
      await WebhookEventModel.create([{ eventId, eventType, processedAt: new Date() }]);
      return true;
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        return false;
      }
      throw err;
    }
  }

  async releaseWebhookEvent(eventId: string): Promise<void> {
    await WebhookEventModel.deleteOne({ eventId });
  }

  async withTransaction<T>(
    fn: (
      txOrderRepo: OrderRepository,
      txInventoryRepo: InventoryRepository,
      txLoyaltyRepo: LoyaltyRepository,
    ) => Promise<T>,
  ): Promise<T> {
    if (this.session) {
      return fn(
        this,
        new MongooseInventoryRepository(this.session),
        new MongooseLoyaltyRepository(this.session),
      );
    }
    const session = await mongoose.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await fn(
          new MongooseOrderRepository(session),
          new MongooseInventoryRepository(session),
          new MongooseLoyaltyRepository(session),
        );
      });
      return result;
    } finally {
      await session.endSession();
    }
  }
}
