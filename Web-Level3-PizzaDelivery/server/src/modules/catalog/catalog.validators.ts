import { z } from 'zod';
import { INGREDIENT_CATEGORIES, INGREDIENT_UNITS } from './catalog.types';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function hasMaxDecimals(val: number, decimals: number): boolean {
  if (!Number.isFinite(val)) return false;
  const factor = 10 ** decimals;
  return Math.abs(val * factor - Math.round(val * factor)) < 1e-9;
}

const priceInrSchema = z
  .number()
  .finite()
  .min(0)
  .max(50000)
  .refine((v) => hasMaxDecimals(v, 2), 'INR amount must have at most 2 decimal places');

const quantitySchema = z
  .number()
  .finite()
  .min(0)
  .refine((v) => hasMaxDecimals(v, 3), 'Quantity must have at most 3 decimal places');

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    slug: z.string().trim().toLowerCase().regex(slugPattern, 'Slug must be lowercase kebab-case').max(80),
    description: z.string().trim().max(400).default(''),
    displayOrder: z.number().int().min(0).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const updateCategorySchema = createCategorySchema.partial().strict();

export const createIngredientSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    slug: z.string().trim().toLowerCase().regex(slugPattern, 'Slug must be lowercase kebab-case').max(100),
    category: z.enum(INGREDIENT_CATEGORIES),
    description: z.string().trim().max(300).default(''),
    priceInr: priceInrSchema,
    unit: z.enum(INGREDIENT_UNITS).default('pcs'),
    stockQuantity: quantitySchema.default(0),
    lowStockThreshold: quantitySchema.default(10),
    isActive: z.boolean().default(true),
  })
  .strict();

export const updateIngredientSchema = createIngredientSchema
  .omit({ stockQuantity: true }) // Stock quantity must only change via InventoryService atomic adjustments
  .partial()
  .strict();

export const pizzaRecipeItemSchema = z
  .object({
    ingredientId: z.string().trim().min(1),
    quantity: z
      .number()
      .finite()
      .positive()
      .max(10000)
      .refine((v) => hasMaxDecimals(v, 3), 'Recipe quantity must have at most 3 decimal places'),
  })
  .strict();

export const createPizzaSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: z.string().trim().toLowerCase().regex(slugPattern, 'Slug must be lowercase kebab-case').max(120),
    description: z.string().trim().min(5).max(600),
    categoryId: z.string().trim().min(1),
    priceInr: z
      .number()
      .finite()
      .positive()
      .max(100000)
      .refine((v) => hasMaxDecimals(v, 2), 'INR amount must have at most 2 decimal places'),
    imageUrl: z.string().trim().max(500).default(''),
    recipeIngredients: z.array(pizzaRecipeItemSchema).default([]),
    isFeatured: z.boolean().default(false),
    isActive: z.boolean().default(true),
  })
  .strict();

export const updatePizzaSchema = createPizzaSchema.partial().strict();

const resourceIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid identifier format');

export const categoryIdParamSchema = z.object({ categoryId: resourceIdSchema }).strict();
export const ingredientIdParamSchema = z.object({ ingredientId: resourceIdSchema }).strict();
export const pizzaIdParamSchema = z.object({ pizzaId: resourceIdSchema }).strict();

export const publicIngredientQuerySchema = z
  .object({
    category: z.enum(INGREDIENT_CATEGORIES).optional(),
  })
  .strict();

export const publicPizzaQuerySchema = z
  .object({
    categorySlug: z.string().trim().toLowerCase().regex(slugPattern).max(120).optional(),
    featured: z.enum(['true', 'false']).optional(),
  })
  .strict();

export const adminIngredientQuerySchema = z
  .object({
    category: z.enum(INGREDIENT_CATEGORIES).optional(),
    onlyActive: z.enum(['true', 'false']).optional(),
  })
  .strict();

export const adminPizzaQuerySchema = z
  .object({
    categorySlug: z.string().trim().toLowerCase().regex(slugPattern).max(120).optional(),
    onlyActive: z.enum(['true', 'false']).optional(),
    onlyFeatured: z.enum(['true', 'false']).optional(),
  })
  .strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateIngredientInput = z.infer<typeof createIngredientSchema>;
export type UpdateIngredientInput = z.infer<typeof updateIngredientSchema>;
export type CreatePizzaInput = z.infer<typeof createPizzaSchema>;
export type UpdatePizzaInput = z.infer<typeof updatePizzaSchema>;
