import { Schema, model, type Document } from 'mongoose';
import { LOYALTY_TRANSACTION_TYPES, type LoyaltyTransactionType } from '../loyalty.types';

export interface LoyaltyTransactionDocument extends Document {
  userId: string;
  type: LoyaltyTransactionType;
  points: number;
  orderId: string | null;
  orderNumber: string | null;
  idempotencyKey: string;
  description: string;
  actorUserId: string | null;
  createdAt: Date;
}

const loyaltyTransactionSchema = new Schema<LoyaltyTransactionDocument>(
  {
    userId: { type: String, required: true, trim: true },
    type: { type: String, enum: LOYALTY_TRANSACTION_TYPES, required: true },
    points: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v !== 0,
        message: 'Loyalty transaction points must be a non-zero integer',
      },
    },
    orderId: { type: String, default: null, trim: true },
    orderNumber: { type: String, default: null, trim: true, maxlength: 40 },
    idempotencyKey: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 240 },
    actorUserId: { type: String, default: null, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

loyaltyTransactionSchema.index({ userId: 1, createdAt: -1 });
loyaltyTransactionSchema.index({ orderId: 1, type: 1 });
loyaltyTransactionSchema.index(
  { idempotencyKey: 1 },
  {
    name: 'uniq_loyalty_idempotency_key',
    unique: true,
  },
);

const appendOnlyError = () =>
  new Error('LoyaltyTransaction records are append-only and cannot be modified or deleted');

loyaltyTransactionSchema.pre(
  /^(updateOne|updateMany|findOneAndUpdate|replaceOne|deleteOne|deleteMany|findOneAndDelete|findOneAndRemove)$/,
  function () {
    throw appendOnlyError();
  },
);

export const LoyaltyTransactionModel = model<LoyaltyTransactionDocument>(
  'LoyaltyTransaction',
  loyaltyTransactionSchema,
);
