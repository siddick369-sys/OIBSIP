import { Schema, model, type Document } from 'mongoose';
import { INGREDIENT_CATEGORIES } from '../../catalog/catalog.types';
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  type OrderIngredientSnapshot,
  type OrderItemSnapshot,
  type OrderPaymentSnapshot,
  type OrderStatus,
  type OrderStatusHistoryEntry,
} from '../order.types';

export interface OrderDocument extends Document {
  orderNumber: string;
  userId: string;
  customerName: string;
  phone: string;
  deliveryAddress: string;
  items: OrderItemSnapshot[];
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
}

const orderIngredientSnapshotSchema = new Schema<OrderIngredientSnapshot>(
  {
    ingredientId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: INGREDIENT_CATEGORIES, required: true },
    unitPriceInr: { type: Number, required: true, min: 0 },
    quantityPerPizza: { type: Number, required: true, min: 0.01 },
  },
  { _id: false },
);

const orderItemSnapshotSchema = new Schema<OrderItemSnapshot>(
  {
    itemType: { type: String, enum: ['catalog', 'custom'], required: true },
    pizzaId: { type: String, default: null },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    quantity: { type: Number, required: true, min: 1 },
    unitPriceInr: { type: Number, required: true, min: 0 },
    lineTotalInr: { type: Number, required: true, min: 0 },
    ingredientSnapshots: { type: [orderIngredientSnapshotSchema], default: [] },
  },
  { _id: false },
);

const orderPaymentSnapshotSchema = new Schema<OrderPaymentSnapshot>(
  {
    provider: { type: String, enum: ['Razorpay'], default: 'Razorpay', required: true },
    mode: { type: String, enum: ['TEST'], default: 'TEST', required: true },
    currency: { type: String, enum: ['INR'], default: 'INR', required: true },
    status: { type: String, enum: PAYMENT_STATUSES, default: 'Pending', required: true },
    amountInr: { type: Number, required: true, min: 0 }, // Stored in INR rupees
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    verifiedByBackend: { type: Boolean, default: false, required: true },
    verifiedAt: { type: Date, default: null },
    needsReconciliation: { type: Boolean, default: false },
    finalizationError: { type: String, default: null, maxlength: 300 },
  },
  { _id: false },
);

const orderStatusHistorySchema = new Schema<OrderStatusHistoryEntry>(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    changedAt: { type: Date, required: true },
    changedBy: { type: String, default: null },
    note: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { _id: false },
);

const orderSchema = new Schema<OrderDocument>(
  {
    orderNumber: { type: String, required: true, unique: true, trim: true },
    userId: { type: String, required: true, trim: true },
    customerName: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    deliveryAddress: { type: String, required: true, trim: true, maxlength: 400 },
    items: {
      type: [orderItemSnapshotSchema],
      required: true,
      validate: {
        validator: (v: OrderItemSnapshot[]) => Array.isArray(v) && v.length >= 1,
        message: 'Order must contain at least one item',
      },
    },
    subtotalInr: { type: Number, required: true, min: 0 },
    deliveryFeeInr: { type: Number, required: true, min: 0 },
    totalInr: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'Pending Payment',
      required: true,
    },
    statusHistory: { type: [orderStatusHistorySchema], default: [] },
    payment: { type: orderPaymentSnapshotSchema, required: true },
    inventoryDeducted: { type: Boolean, default: false, required: true },
    idempotencyKey: { type: String, default: null },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index(
  { 'payment.razorpayOrderId': 1 },
  {
    name: 'uniq_payment_razorpay_order_id',
    unique: true,
    partialFilterExpression: { 'payment.razorpayOrderId': { $type: 'string' } },
  },
);
orderSchema.index(
  { 'payment.razorpayPaymentId': 1 },
  {
    name: 'uniq_payment_razorpay_payment_id',
    unique: true,
    partialFilterExpression: { 'payment.razorpayPaymentId': { $type: 'string' } },
  },
);
orderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  },
);

export const OrderModel = model<OrderDocument>('Order', orderSchema);
