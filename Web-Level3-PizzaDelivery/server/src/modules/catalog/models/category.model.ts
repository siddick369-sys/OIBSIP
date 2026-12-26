import { Schema, model, type Document } from 'mongoose';

export interface CategoryDocument extends Document {
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<CategoryDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', trim: true, maxlength: 400 },
    displayOrder: { type: Number, default: 0, min: 0, required: true },
    isActive: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

categorySchema.index({ isActive: 1, displayOrder: 1 });

export const CategoryModel = model<CategoryDocument>('Category', categorySchema);
