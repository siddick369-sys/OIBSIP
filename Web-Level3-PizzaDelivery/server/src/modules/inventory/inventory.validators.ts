import { z } from 'zod';
import { STOCK_MOVEMENT_TYPES } from './inventory.types';

function hasMaxDecimals(val: number, decimals: number): boolean {
  if (!Number.isFinite(val)) return false;
  const factor = 10 ** decimals;
  return Math.abs(val * factor - Math.round(val * factor)) < 1e-9;
}

export const adjustStockSchema = z
  .object({
    ingredientId: z.string().trim().min(1),
    type: z.enum(STOCK_MOVEMENT_TYPES),
    delta: z
      .number()
      .finite()
      .refine((val) => val !== 0, 'Stock delta must be non-zero')
      .refine((val) => hasMaxDecimals(val, 3), 'Stock delta must have at most 3 decimal places'),
    reason: z.string().trim().min(3).max(300),
    idempotencyKey: z.string().trim().min(8).max(128).optional(),
  })
  .strict()
  .refine(
    (data) => (data.type === 'Restock' ? data.delta > 0 : true),
    'Restock delta must be positive',
  );

export const updateThresholdSchema = z
  .object({
    lowStockThreshold: z
      .number()
      .finite()
      .min(0)
      .max(100000)
      .refine((val) => hasMaxDecimals(val, 3), 'Threshold must have at most 3 decimal places'),
  })
  .strict();

const resourceIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid identifier format');

export const inventoryIngredientIdParamSchema = z
  .object({ ingredientId: resourceIdSchema })
  .strict();

export const stockMovementQuerySchema = z
  .object({
    ingredientId: resourceIdSchema.optional(),
    orderId: resourceIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
export type UpdateThresholdInput = z.infer<typeof updateThresholdSchema>;
