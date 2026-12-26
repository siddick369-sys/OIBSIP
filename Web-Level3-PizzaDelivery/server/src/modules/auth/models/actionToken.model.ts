import { Schema, model, type Document } from 'mongoose';
import type { ActionTokenPurpose } from '../auth.types';

export interface ActionTokenDocument extends Document {
  tokenHash: string;
  userId: string;
  purpose: ActionTokenPurpose;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

const actionTokenSchema = new Schema<ActionTokenDocument>({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  purpose: { type: String, enum: ['email_verification', 'password_reset'], required: true },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  consumedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, required: true },
});

export const ActionTokenModel = model<ActionTokenDocument>('ActionToken', actionTokenSchema);
