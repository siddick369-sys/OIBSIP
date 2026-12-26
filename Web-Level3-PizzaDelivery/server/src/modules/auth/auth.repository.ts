import mongoose, { type ClientSession } from 'mongoose';
import type {
  ActionTokenEntity,
  ActionTokenPurpose,
  RefreshTokenEntity,
  SessionEntity,
  UserEntity,
} from './auth.types';
import { ActionTokenModel } from './models/actionToken.model';
import { RefreshTokenModel } from './models/refreshToken.model';
import { SessionModel } from './models/session.model';
import { UserModel } from './models/user.model';

export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserEntity | null>;
  findUserById(userId: string): Promise<UserEntity | null>;
  createUser(input: Omit<UserEntity, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserEntity>;
  markEmailVerified(userId: string): Promise<void>;
  updatePasswordAndBumpSecurityVersion(userId: string, passwordHash: string): Promise<void>;
  bumpSecurityVersion(userId: string): Promise<void>;

  createSession(session: Omit<SessionEntity, 'createdAt'>): Promise<SessionEntity>;
  findSessionById(sessionId: string): Promise<SessionEntity | null>;
  listActiveSessionsByUser(userId: string, now: Date): Promise<SessionEntity[]>;
  updateSessionOnRefresh(
    sessionId: string,
    newRefreshTokenHash: string,
    lastUsedAt: Date,
    idleExpiresAt: Date,
  ): Promise<void>;
  revokeSession(sessionId: string, reason: string, now: Date): Promise<boolean>;
  revokeAllSessionsForUser(userId: string, reason: string, now: Date): Promise<number>;

  createRefreshToken(token: RefreshTokenEntity): Promise<RefreshTokenEntity>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenEntity | null>;
  /**
   * Atomically marks a refresh token as consumed if and only if
   * consumedAt === null AND revokedAt === null AND expiresAt > now.
   * Returns the consumed token, or null if already consumed/revoked/expired.
   */
  consumeRefreshTokenAtomically(
    tokenHash: string,
    replacedBy: string,
    now: Date,
  ): Promise<RefreshTokenEntity | null>;
  revokeRefreshTokenFamily(familyId: string, now: Date): Promise<void>;
  revokeAllRefreshTokensForUser(userId: string, now: Date): Promise<void>;

  createActionToken(token: ActionTokenEntity): Promise<ActionTokenEntity>;
  consumeActionTokenAtomically(
    tokenHash: string,
    purpose: ActionTokenPurpose,
    now: Date,
  ): Promise<ActionTokenEntity | null>;
  invalidateActionTokensForUser(
    userId: string,
    purpose: ActionTokenPurpose,
    now: Date,
  ): Promise<void>;

  /**
   * Executes a multi-document operation inside a MongoDB transaction (replica set)
   * or an atomic rollback scope in tests.
   */
  withTransaction<T>(fn: (txRepo: AuthRepository) => Promise<T>): Promise<T>;
}

function mapUser(doc: {
  _id: unknown;
  email: string;
  fullName: string;
  passwordHash: string;
  role: 'customer' | 'admin';
  isEmailVerified: boolean;
  isActive: boolean;
  isSuspended: boolean;
  passwordChangedAt: Date | null;
  securityVersion: number;
  createdAt: Date;
  updatedAt: Date;
}): UserEntity {
  return {
    id: String(doc._id),
    email: doc.email,
    fullName: doc.fullName,
    passwordHash: doc.passwordHash,
    role: doc.role,
    isEmailVerified: doc.isEmailVerified,
    isActive: doc.isActive,
    isSuspended: doc.isSuspended,
    passwordChangedAt: doc.passwordChangedAt,
    securityVersion: doc.securityVersion,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function mapSession(doc: {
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
}): SessionEntity {
  return {
    sessionId: doc.sessionId,
    userId: doc.userId,
    refreshTokenFamilyId: doc.refreshTokenFamilyId,
    currentRefreshTokenHash: doc.currentRefreshTokenHash,
    createdAt: doc.createdAt,
    lastUsedAt: doc.lastUsedAt,
    idleExpiresAt: doc.idleExpiresAt,
    absoluteExpiresAt: doc.absoluteExpiresAt,
    revokedAt: doc.revokedAt,
    revokeReason: doc.revokeReason,
    userAgent: doc.userAgent,
  };
}

export class MongooseAuthRepository implements AuthRepository {
  constructor(private readonly session?: ClientSession) {}

  async withTransaction<T>(fn: (txRepo: AuthRepository) => Promise<T>): Promise<T> {
    if (this.session) {
      return fn(this);
    }
    const dbSession = await mongoose.startSession();
    try {
      let result!: T;
      await dbSession.withTransaction(async () => {
        result = await fn(new MongooseAuthRepository(dbSession));
      });
      return result;
    } finally {
      await dbSession.endSession();
    }
  }
  async findUserByEmail(email: string): Promise<UserEntity | null> {
    const doc = await UserModel.findOne({ email: email.toLowerCase().trim() }).lean();
    return doc ? mapUser(doc) : null;
  }

  async findUserById(userId: string): Promise<UserEntity | null> {
    try {
      const doc = await UserModel.findById(userId).lean();
      return doc ? mapUser(doc) : null;
    } catch {
      return null;
    }
  }

  async createUser(input: Omit<UserEntity, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserEntity> {
    const doc = await UserModel.create(input);
    return mapUser(doc.toObject());
  }

  async markEmailVerified(userId: string): Promise<void> {
    await UserModel.updateOne(
      { _id: userId },
      { $set: { isEmailVerified: true } },
      { session: this.session },
    );
  }

  async updatePasswordAndBumpSecurityVersion(userId: string, passwordHash: string): Promise<void> {
    await UserModel.updateOne(
      { _id: userId },
      {
        $set: { passwordHash, passwordChangedAt: new Date() },
        $inc: { securityVersion: 1 },
      },
      { session: this.session },
    );
  }

  async bumpSecurityVersion(userId: string): Promise<void> {
    await UserModel.updateOne(
      { _id: userId },
      { $inc: { securityVersion: 1 } },
      { session: this.session },
    );
  }

  async createSession(session: Omit<SessionEntity, 'createdAt'>): Promise<SessionEntity> {
    const doc = await SessionModel.create(session);
    return mapSession(doc.toObject());
  }

  async findSessionById(sessionId: string): Promise<SessionEntity | null> {
    const doc = await SessionModel.findOne({ sessionId }).lean();
    return doc ? mapSession(doc) : null;
  }

  async listActiveSessionsByUser(userId: string, now: Date): Promise<SessionEntity[]> {
    const docs = await SessionModel.find({
      userId,
      revokedAt: null,
      idleExpiresAt: { $gt: now },
      absoluteExpiresAt: { $gt: now },
    })
      .sort({ lastUsedAt: -1 })
      .lean();
    return docs.map(mapSession);
  }

  async updateSessionOnRefresh(
    sessionId: string,
    newRefreshTokenHash: string,
    lastUsedAt: Date,
    idleExpiresAt: Date,
  ): Promise<void> {
    await SessionModel.updateOne(
      { sessionId },
      { $set: { currentRefreshTokenHash: newRefreshTokenHash, lastUsedAt, idleExpiresAt } },
    );
  }

  async revokeSession(sessionId: string, reason: string, now: Date): Promise<boolean> {
    const res = await SessionModel.updateOne(
      { sessionId, revokedAt: null },
      { $set: { revokedAt: now, revokeReason: reason } },
      { session: this.session },
    );
    return res.modifiedCount > 0;
  }

  async revokeAllSessionsForUser(userId: string, reason: string, now: Date): Promise<number> {
    const res = await SessionModel.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: now, revokeReason: reason } },
      { session: this.session },
    );
    return res.modifiedCount;
  }

  async createRefreshToken(token: RefreshTokenEntity): Promise<RefreshTokenEntity> {
    const doc = await RefreshTokenModel.create(token);
    return doc.toObject();
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenEntity | null> {
    return RefreshTokenModel.findOne({ tokenHash }).lean();
  }

  async consumeRefreshTokenAtomically(
    tokenHash: string,
    replacedBy: string,
    now: Date,
  ): Promise<RefreshTokenEntity | null> {
    return RefreshTokenModel.findOneAndUpdate(
      {
        tokenHash,
        consumedAt: null,
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { consumedAt: now, replacedBy } },
      { new: true },
    ).lean();
  }

  async revokeRefreshTokenFamily(familyId: string, now: Date): Promise<void> {
    await RefreshTokenModel.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: now } },
    );
  }

  async revokeAllRefreshTokensForUser(userId: string, now: Date): Promise<void> {
    await RefreshTokenModel.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: now } },
      { session: this.session },
    );
  }

  async createActionToken(token: ActionTokenEntity): Promise<ActionTokenEntity> {
    const doc = await ActionTokenModel.create(token);
    return doc.toObject();
  }

  async consumeActionTokenAtomically(
    tokenHash: string,
    purpose: ActionTokenPurpose,
    now: Date,
  ): Promise<ActionTokenEntity | null> {
    return ActionTokenModel.findOneAndUpdate(
      { tokenHash, purpose, consumedAt: null, expiresAt: { $gt: now } },
      { $set: { consumedAt: now } },
      { new: true },
    ).lean();
  }

  async invalidateActionTokensForUser(
    userId: string,
    purpose: ActionTokenPurpose,
    now: Date,
  ): Promise<void> {
    await ActionTokenModel.updateMany(
      { userId, purpose, consumedAt: null },
      { $set: { consumedAt: now } },
    );
  }
}
