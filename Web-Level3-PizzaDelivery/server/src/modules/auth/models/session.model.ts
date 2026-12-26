import { Schema, model, type Document } from 'mongoose';

export interface SessionDocument extends Document {
  sessionId: string;
  userId: string;
  refreshTokenFamilyId: string;
  currentRefreshTokenHash: string;
  lastUsedAt: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
  revokedAt: Date | null;
  revokeReason: string | null;
  userAgent: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<SessionDocument>(
  {
    sessionId: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    refreshTokenFamilyId: { type: String, required: true, index: true },
    currentRefreshTokenHash: { type: String, required: true },
    lastUsedAt: { type: Date, required: true },
    idleExpiresAt: { type: Date, required: true },
    // TTL index cleans up asynchronously only; explicit expiration checks remain mandatory in code.
    absoluteExpiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    revokedAt: { type: Date, default: null },
    revokeReason: { type: String, default: null },
    userAgent: { type: String, default: null, maxlength: 256 },
  },
  { timestamps: true },
);

sessionSchema.index({ userId: 1, revokedAt: 1 });

export const SessionModel = model<SessionDocument>('Session', sessionSchema);
