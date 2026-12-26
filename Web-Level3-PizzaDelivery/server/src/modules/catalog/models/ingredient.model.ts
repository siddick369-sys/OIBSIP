import { Schema, model, type Document } from 'mongoose';
import {
  INGREDIENT_CATEGORIES,
  INGREDIENT_UNITS,
  type IngredientCategory,
  type IngredientUnit,
} from '../catalog.types';

export interface IngredientDocument extends Document {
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

const ingredientSchema = new Schema<IngredientDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 100 },
    category: { type: String, enum: INGREDIENT_CATEGORIES, required: true },
    description: { type: String, default: '', trim: true, maxlength: 300 },
    priceInr: { type: Number, required: true, min: 0 },
    unit: { type: String, enum: INGREDIENT_UNITS, required: true, default: 'pcs' },
    stockQuantity: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, required: true, min: 0, default: 10 },
    isActive: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

ingredientSchema.index({ category: 1, isActive: 1 });
ingredientSchema.index({ isActive: 1, stockQuantity: 1, lowStockThreshold: 1 });

export const IngredientModel = model<IngredientDocument>('Ingredient', ingredientSchema);
