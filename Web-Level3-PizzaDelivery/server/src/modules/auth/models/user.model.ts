import { Schema, model, type Document } from 'mongoose';
import type { UserRole } from '../auth.types';

export interface UserDocument extends Document {
  email: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  isEmailVerified: boolean;
  isActive: boolean;
  isSuspended: boolean;
  passwordChangedAt: Date | null;
  securityVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer', required: true },
    isEmailVerified: { type: Boolean, default: false, required: true },
    isActive: { type: Boolean, default: true, required: true },
    isSuspended: { type: Boolean, default: false, required: true },
    passwordChangedAt: { type: Date, default: null },
    securityVersion: { type: Number, default: 1, min: 1, required: true },
  },
  { timestamps: true },
);

export const UserModel = model<UserDocument>('User', userSchema);
