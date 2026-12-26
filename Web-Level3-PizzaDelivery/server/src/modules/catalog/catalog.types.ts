export const INGREDIENT_CATEGORIES = ['base', 'sauce', 'cheese', 'vegetable', 'meat'] as const;
export type IngredientCategory = (typeof INGREDIENT_CATEGORIES)[number];

export const INGREDIENT_UNITS = ['pcs', 'g', 'ml', 'kg', 'l'] as const;
export type IngredientUnit = (typeof INGREDIENT_UNITS)[number];

export type AvailabilityStatus = 'available' | 'low_stock' | 'out_of_stock';

export interface CategoryEntity {
  id: string;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IngredientEntity {
  id: string;
  name: string;
  slug: string;
  category: IngredientCategory;
  description: string;
  priceInr: number;
  unit: IngredientUnit;
  stockQuantity: number;
  lowStockThreshold: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PizzaRecipeItem {
  ingredientId: string;
  quantity: number;
}

export interface PizzaEntity {
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  categorySlug: string;
  priceInr: number;
  imageUrl: string;
  recipeIngredients: PizzaRecipeItem[];
  isFeatured: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function computeAvailabilityStatus(
  stockQuantity: number,
  lowStockThreshold: number,
): AvailabilityStatus {
  if (stockQuantity <= 0) return 'out_of_stock';
  if (stockQuantity <= lowStockThreshold) return 'low_stock';
  return 'available';
}
