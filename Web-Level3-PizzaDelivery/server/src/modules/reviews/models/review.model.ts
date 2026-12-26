import { Schema, model, type Document } from 'mongoose';
import { REVIEW_STATUSES, type ReviewStatus } from '../review.types';

export interface ReviewDocument extends Document {
  pizzaId: string;
  userId: string;
  authorName: string;
  orderId: string;
  orderNumber: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  moderationNote: string;
  moderatedBy: string | null;
  moderatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<ReviewDocument>(
  {
    pizzaId: { type: String, required: true, trim: true },
    userId: { type: String, required: true, trim: true },
    authorName: { type: String, required: true, trim: true, maxlength: 120 },
    orderId: { type: String, required: true, trim: true },
    orderNumber: { type: String, required: true, trim: true, maxlength: 40 },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v >= 1 && v <= 5,
        message: 'Rating must be an integer between 1 and 5',
      },
    },
    comment: { type: String, default: '', trim: true, maxlength: 1000 },
    status: { type: String, enum: REVIEW_STATUSES, default: 'Pending', required: true },
    moderationNote: { type: String, default: '', trim: true, maxlength: 300 },
    moderatedBy: { type: String, default: null, trim: true },
    moderatedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

reviewSchema.index(
  { userId: 1, orderId: 1, pizzaId: 1 },
  {
    name: 'uniq_review_user_order_pizza',
    unique: true,
  },
);
reviewSchema.index({ pizzaId: 1, status: 1, createdAt: -1 });
reviewSchema.index({ status: 1, createdAt: -1 });
reviewSchema.index({ userId: 1, createdAt: -1 });

export const ReviewModel = model<ReviewDocument>('Review', reviewSchema);
