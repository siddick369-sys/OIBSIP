import { Schema, model, type Document } from 'mongoose';

export interface RefreshTokenDocument extends Document {
  tokenHash: string;
  familyId: string;
  sessionId: string;
  userId: string;
  issuedAt: Date;
  expiresAt: Date;
  consumedAt: Date | null;
  revokedAt: Date | null;
  replacedBy: string | null;
}

const refreshTokenSchema = new Schema<RefreshTokenDocument>({
  tokenHash: { type: String, required: true, unique: true },
  familyId: { type: String, required: true, index: true },
  sessionId: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  issuedAt: { type: Date, required: true },
  // TTL index is asynchronous cleanup only; explicit checks always run in code.
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  consumedAt: { type: Date, default: null },
  revokedAt: { type: Date, default: null },
  replacedBy: { type: String, default: null },
});

export const RefreshTokenModel = model<RefreshTokenDocument>('RefreshToken', refreshTokenSchema);
