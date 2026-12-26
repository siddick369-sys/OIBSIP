import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

export const loyaltyTransactionsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const rewardIdParamSchema = z
  .object({
    rewardId: z.string().regex(objectIdRegex, 'Invalid reward ID'),
  })
  .strict();

export const createLoyaltyRewardSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(60)
      .regex(/^[a-z0-9-]+$/, 'Code must contain lowercase letters, numbers, and hyphens only'),
    title: z.string().trim().min(2).max(100),
    description: z.string().trim().min(4).max(300),
    pointsRequired: z.number().int().min(1).max(100_000),
    isActive: z.boolean().default(true),
    displayOrder: z.number().int().min(0).max(10_000).default(0),
  })
  .strict();

export const updateLoyaltyRewardSchema = z
  .object({
    title: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().min(4).max(300).optional(),
    pointsRequired: z.number().int().min(1).max(100_000).optional(),
    isActive: z.boolean().optional(),
    displayOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided',
  });

export type CreateLoyaltyRewardInput = z.infer<typeof createLoyaltyRewardSchema>;
export type UpdateLoyaltyRewardInput = z.infer<typeof updateLoyaltyRewardSchema>;
