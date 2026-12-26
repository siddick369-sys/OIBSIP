import { Schema, model, type Document } from 'mongoose';
import { INGREDIENT_UNITS, type IngredientUnit } from '../../catalog/catalog.types';
import { STOCK_MOVEMENT_TYPES, type StockMovementType } from '../inventory.types';

export interface StockMovementDocument extends Document {
  ingredientId: string;
  ingredientName: string;
  type: StockMovementType;
  previousQuantity: number;
  delta: number;
  newQuantity: number;
  unit: IngredientUnit;
  reason: string;
  orderId: string | null;
  actorUserId: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
}

const stockMovementSchema = new Schema<StockMovementDocument>(
  {
    ingredientId: { type: String, required: true, trim: true },
    ingredientName: { type: String, required: true, trim: true, maxlength: 100 },
    type: { type: String, enum: STOCK_MOVEMENT_TYPES, required: true },
    previousQuantity: { type: Number, required: true, min: 0 },
    delta: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isFinite(v) && v !== 0,
        message: 'Stock movement delta must be a non-zero finite number',
      },
    },
    newQuantity: { type: Number, required: true, min: 0 },
    unit: { type: String, enum: INGREDIENT_UNITS, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 300 },
    orderId: { type: String, default: null },
    actorUserId: { type: String, default: null },
    idempotencyKey: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

stockMovementSchema.index({ ingredientId: 1, createdAt: -1 });
stockMovementSchema.index({ orderId: 1, createdAt: -1 });
stockMovementSchema.index({ type: 1, createdAt: -1 });
stockMovementSchema.index(
  { idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  },
);

const appendOnlyError = () =>
  new Error('StockMovement records are append-only and cannot be modified or deleted');
stockMovementSchema.pre(
  /^(updateOne|updateMany|findOneAndUpdate|replaceOne|deleteOne|deleteMany|findOneAndDelete|findOneAndRemove)$/,
  function () {
    throw appendOnlyError();
  },
);

export const StockMovementModel = model<StockMovementDocument>(
  'StockMovement',
  stockMovementSchema,
);
