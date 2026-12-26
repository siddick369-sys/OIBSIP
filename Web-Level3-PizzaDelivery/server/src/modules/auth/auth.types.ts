export type UserRole = 'customer' | 'admin';

export type Permission =
  | 'orders:read_own'
  | 'orders:create'
  | 'profile:manage_own'
  | 'admin:dashboard'
  | 'admin:catalog'
  | 'admin:inventory'
  | 'admin:orders'
  | 'admin:settings';

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  customer: ['orders:read_own', 'orders:create', 'profile:manage_own'],
  admin: [
    'orders:read_own',
    'orders:create',
    'profile:manage_own',
    'admin:dashboard',
    'admin:catalog',
    'admin:inventory',
    'admin:orders',
    'admin:settings',
  ],
};

export interface UserEntity {
  id: string;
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

export interface SafeUserDTO {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isEmailVerified: boolean;
  permissions: readonly Permission[];
}

export function toSafeUserDTO(user: UserEntity): SafeUserDTO {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isEmailVerified: user.isEmailVerified,
    permissions: ROLE_PERMISSIONS[user.role],
  };
}

export interface SessionEntity {
  sessionId: string;
  userId: string;
  refreshTokenFamilyId: string;
  currentRefreshTokenHash: string;
  createdAt: Date;
  lastUsedAt: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
  revokedAt: Date | null;
  revokeReason: string | null;
  userAgent: string | null;
}

export interface RefreshTokenEntity {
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

export type ActionTokenPurpose = 'email_verification' | 'password_reset';

export interface ActionTokenEntity {
  tokenHash: string;
  userId: string;
  purpose: ActionTokenPurpose;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}
