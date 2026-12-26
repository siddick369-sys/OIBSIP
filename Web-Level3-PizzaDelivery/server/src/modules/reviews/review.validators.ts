import { z } from 'zod';

const entityIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid identifier');

export const pizzaIdParamSchema = z
  .object({
    pizzaId: entityIdSchema,
  })
  .strict();

export const reviewIdParamSchema = z
  .object({
    reviewId: entityIdSchema,
  })
  .strict();

export const publicReviewListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict();

export const adminReviewListQuerySchema = z
  .object({
    status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const createReviewSchema = z
  .object({
    pizzaId: entityIdSchema,
    orderId: entityIdSchema,
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).default(''),
  })
  .strict();

export const updateReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5).optional(),
    comment: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((val) => val.rating !== undefined || val.comment !== undefined, {
    message: 'At least rating or comment must be provided',
  });

export const moderateReviewSchema = z
  .object({
    status: z.enum(['Approved', 'Rejected']),
    moderationNote: z.string().trim().max(300).default(''),
  })
  .strict();

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;
