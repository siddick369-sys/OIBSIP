import { Schema, model, type Document } from 'mongoose';
import type { PizzaRecipeItem } from '../catalog.types';

export interface PizzaDocument extends Document {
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

const pizzaRecipeItemSchema = new Schema<PizzaRecipeItem>(
  {
    ingredientId: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0.01 },
  },
  { _id: false },
);

const pizzaSchema = new Schema<PizzaDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 600 },
    categoryId: { type: String, required: true, trim: true, index: true },
    categorySlug: { type: String, required: true, lowercase: true, trim: true, maxlength: 80 },
    priceInr: { type: Number, required: true, min: 1 },
    imageUrl: { type: String, default: '', trim: true, maxlength: 500 },
    recipeIngredients: { type: [pizzaRecipeItemSchema], default: [] },
    isFeatured: { type: Boolean, default: false, required: true },
    isActive: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

pizzaSchema.index({ categorySlug: 1, isActive: 1, priceInr: 1 });
pizzaSchema.index({ isFeatured: 1, isActive: 1 });

export const PizzaModel = model<PizzaDocument>('Pizza', pizzaSchema);
