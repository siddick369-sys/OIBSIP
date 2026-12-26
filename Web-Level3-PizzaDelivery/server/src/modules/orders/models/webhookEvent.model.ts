import { Schema, model, type Document } from 'mongoose';

export interface WebhookEventDocument extends Document {
  eventId: string;
  eventType: string;
  processedAt: Date;
}

const webhookEventSchema = new Schema<WebhookEventDocument>(
  {
    eventId: { type: String, required: true, unique: true, trim: true, maxlength: 200 },
    eventType: { type: String, required: true, trim: true, maxlength: 100 },
    processedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: false },
);

// Automatically expire processed webhook event markers after 30 days
webhookEventSchema.index({ processedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const WebhookEventModel = model<WebhookEventDocument>('WebhookEvent', webhookEventSchema);
