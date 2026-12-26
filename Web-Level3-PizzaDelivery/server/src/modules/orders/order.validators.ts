import { z } from 'zod';
import { ORDER_STATUSES } from './order.types';

export const catalogOrderItemInputSchema = z
  .object({
    itemType: z.literal('catalog'),
    pizzaId: z.string().trim().min(1),
    quantity: z.number().int().min(1).max(20),
  })
  .strict();

export const customOrderItemInputSchema = z
  .object({
    itemType: z.literal('custom'),
    baseId: z.string().trim().min(1),
    sauceId: z.string().trim().min(1),
    cheeseId: z.string().trim().min(1),
    vegetableIds: z.array(z.string().trim().min(1)).max(10).default([]),
    quantity: z.number().int().min(1).max(20),
  })
  .strict();

export const orderItemInputSchema = z.discriminatedUnion('itemType', [
  catalogOrderItemInputSchema,
  customOrderItemInputSchema,
]);

export const quoteCartSchema = z
  .object({
    items: z.array(orderItemInputSchema).min(1).max(25),
  })
  .strict();

export const createOrderSchema = z
  .object({
    customerName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(20),
    deliveryAddress: z.string().trim().min(8).max(400),
    items: z.array(orderItemInputSchema).min(1).max(25),
    idempotencyKey: z.string().trim().min(8).max(128).optional(),
  })
  .strict(); // Rejects client-supplied totals, unitPriceInr, status, role, or payment flags

export const verifyRazorpayTestPaymentSchema = z
  .object({
    razorpayOrderId: z.string().trim().min(1).max(128),
    razorpayPaymentId: z.string().trim().min(1).max(128),
    razorpaySignature: z.string().trim().min(16).max(256),
  })
  .strict();

export const createRazorpayOrderBodySchema = z.object({}).strict();

export const razorpayWebhookBodySchema = z
  .object({
    event: z.string().trim().min(1).max(128),
    payload: z.record(z.unknown()).optional(),
  })
  .passthrough();

export const transitionOrderStatusSchema = z
  .object({
    status: z.enum(ORDER_STATUSES),
    note: z.string().trim().max(300).default(''),
  })
  .strict();

const resourceIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid identifier format');

export const orderIdParamSchema = z.object({ orderId: resourceIdSchema }).strict();

export const customerOrderListQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const adminOrderListQuerySchema = z
  .object({
    status: z.enum(ORDER_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

export type OrderItemInput = z.infer<typeof orderItemInputSchema>;
export type QuoteCartInput = z.infer<typeof quoteCartSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type VerifyRazorpayTestPaymentInput = z.infer<typeof verifyRazorpayTestPaymentSchema>;
export type TransitionOrderStatusInput = z.infer<typeof transitionOrderStatusSchema>;
