import { Schema, model, type Document } from 'mongoose';

export interface LoyaltyRewardDocument extends Document {
  code: string;
  title: string;
  description: string;
  pointsRequired: number;
  isActive: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const loyaltyRewardSchema = new Schema<LoyaltyRewardDocument>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 60,
    },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    pointsRequired: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v >= 1,
        message: 'pointsRequired must be a positive integer',
      },
    },
    isActive: { type: Boolean, default: true, required: true },
    displayOrder: { type: Number, default: 0, required: true },
  },
  { timestamps: true },
);

loyaltyRewardSchema.index({ isActive: 1, pointsRequired: 1, displayOrder: 1 });

export const LoyaltyRewardModel = model<LoyaltyRewardDocument>(
  'LoyaltyReward',
  loyaltyRewardSchema,
);
