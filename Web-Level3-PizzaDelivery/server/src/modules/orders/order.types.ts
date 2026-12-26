import type { IngredientCategory } from '../catalog/catalog.types';

export const ORDER_STATUSES = [
  'Pending Payment',
  'Received',
  'In Kitchen',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Failed',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'Pending',
  'Paid (Test Mode)',
  'Failed',
  'Cancelled',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  'Pending Payment': ['Received', 'Failed', 'Cancelled'],
  Received: ['In Kitchen', 'Cancelled'],
  'In Kitchen': ['Out for Delivery', 'Cancelled'],
  'Out for Delivery': ['Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
  Failed: [],
};

export function isValidOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  return VALID_ORDER_TRANSITIONS[from].includes(to);
}

/**
 * Snapshot of a custom or catalog ingredient in an order.
 * Custom pizzas assume `quantityPerPizza: 1` (one portioned `pcs` or serving unit per pizza).
 */
export interface OrderIngredientSnapshot {
  ingredientId: string;
  name: string;
  category: IngredientCategory;
  unitPriceInr: number;
  quantityPerPizza: number;
}

export interface OrderItemSnapshot {
  itemType: 'catalog' | 'custom';
  pizzaId: string | null;
  name: string;
  description: string;
  quantity: number;
  unitPriceInr: number;
  lineTotalInr: number;
  ingredientSnapshots: OrderIngredientSnapshot[];
}

/**
 * All `*Inr` monetary fields store INR in rupees (2-decimal max precision).
 * Razorpay gateway amounts are in paise (`Math.round(amountInr * 100)`).
 */
export interface OrderPaymentSnapshot {
  provider: 'Razorpay';
  mode: 'TEST';
  currency: 'INR';
  status: PaymentStatus;
  amountInr: number;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  verifiedByBackend: boolean;
  verifiedAt: Date | null;
  needsReconciliation?: boolean;
  finalizationError?: string | null;
}

export interface VerifiedRazorpayPaymentDetails {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  amountPaise: number;
  currency: string;
  status: 'captured' | 'authorized' | 'failed' | 'created' | string;
  mode?: 'TEST';
}

export interface RazorpayPaymentVerifier {
  fetchTestPayment(
    razorpayOrderId: string,
    razorpayPaymentId: string,
  ): Promise<VerifiedRazorpayPaymentDetails>;
}

export interface CreatedRazorpayOrder {
  razorpayOrderId: string;
  amountPaise: number;
  currency: 'INR';
  receipt: string;
  status: string;
  mode: 'TEST';
}

export interface RazorpayOrderCreator {
  createTestOrder(input: {
    amountPaise: number;
    currency: 'INR';
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<CreatedRazorpayOrder>;
}

export interface RazorpayWebhookResult {
  received: boolean;
  processed: boolean;
  duplicate?: boolean;
  ignored?: boolean;
  reconciliationRequired?: boolean;
  reason?: string;
  orderId?: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  changedAt: Date;
  changedBy: string | null;
  note: string;
}

export interface OrderEntity {
  id: string;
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

export interface CartQuote {
  items: OrderItemSnapshot[];
  subtotalInr: number;
  deliveryFeeInr: number;
  totalInr: number;
  currency: 'INR';
}
