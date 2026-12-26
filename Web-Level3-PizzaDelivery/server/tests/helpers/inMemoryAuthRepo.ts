import crypto from 'crypto';
import type { AuthRepository } from '../../src/modules/auth/auth.repository';
import type {
  ActionTokenEntity,
  ActionTokenPurpose,
  RefreshTokenEntity,
  SessionEntity,
  UserEntity,
} from '../../src/modules/auth/auth.types';

/**
 * In-memory AuthRepository for unit/integration security tests.
 * NOT a live MongoDB proof; enforces identical atomic single-use semantics.
 */
export class InMemoryAuthRepository implements AuthRepository {
  public users = new Map<string, UserEntity>();
  public sessions = new Map<string, SessionEntity>();
  public refreshTokens = new Map<string, RefreshTokenEntity>();
  public actionTokens = new Map<string, ActionTokenEntity>();

  async withTransaction<T>(fn: (txRepo: AuthRepository) => Promise<T>): Promise<T> {
    const snapUsers = new Map(
      [...this.users.entries()].map(([k, v]) => [k, { ...v }]),
    );
    const snapSessions = new Map(
      [...this.sessions.entries()].map(([k, v]) => [k, { ...v }]),
    );
    const snapRefresh = new Map(
      [...this.refreshTokens.entries()].map(([k, v]) => [k, { ...v }]),
    );
    const snapAction = new Map(
      [...this.actionTokens.entries()].map(([k, v]) => [k, { ...v }]),
    );

    try {
      return await fn(this);
    } catch (err) {
      this.users = snapUsers;
      this.sessions = snapSessions;
      this.refreshTokens = snapRefresh;
      this.actionTokens = snapAction;
      throw err;
    }
  }

  async findUserByEmail(email: string): Promise<UserEntity | null> {
    const norm = email.toLowerCase().trim();
    for (const u of this.users.values()) {
      if (u.email === norm) return { ...u };
    }
    return null;
  }

  async findUserById(userId: string): Promise<UserEntity | null> {
    const u = this.users.get(userId);
    return u ? { ...u } : null;
  }

  async createUser(input: Omit<UserEntity, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserEntity> {
    const now = new Date();
    const user: UserEntity = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return { ...user };
  }

  async markEmailVerified(userId: string): Promise<void> {
    const u = this.users.get(userId);
    if (u) u.isEmailVerified = true;
  }

  async updatePasswordAndBumpSecurityVersion(userId: string, passwordHash: string): Promise<void> {
    const u = this.users.get(userId);
    if (u) {
      u.passwordHash = passwordHash;
      u.passwordChangedAt = new Date();
      u.securityVersion += 1;
      u.updatedAt = new Date();
    }
  }

  async bumpSecurityVersion(userId: string): Promise<void> {
    const u = this.users.get(userId);
    if (u) {
      u.securityVersion += 1;
      u.updatedAt = new Date();
    }
  }

  async createSession(session: Omit<SessionEntity, 'createdAt'>): Promise<SessionEntity> {
    const full: SessionEntity = { ...session, createdAt: new Date() };
    this.sessions.set(full.sessionId, full);
    return { ...full };
  }

  async findSessionById(sessionId: string): Promise<SessionEntity | null> {
    const s = this.sessions.get(sessionId);
    return s ? { ...s } : null;
  }

  async listActiveSessionsByUser(userId: string, now: Date): Promise<SessionEntity[]> {
    return [...this.sessions.values()]
      .filter(
        (s) =>
          s.userId === userId &&
          s.revokedAt === null &&
          s.idleExpiresAt.getTime() > now.getTime() &&
          s.absoluteExpiresAt.getTime() > now.getTime(),
      )
      .map((s) => ({ ...s }));
  }

  async updateSessionOnRefresh(
    sessionId: string,
    newRefreshTokenHash: string,
    lastUsedAt: Date,
    idleExpiresAt: Date,
  ): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s) {
      s.currentRefreshTokenHash = newRefreshTokenHash;
      s.lastUsedAt = lastUsedAt;
      s.idleExpiresAt = idleExpiresAt;
    }
  }

  async revokeSession(sessionId: string, reason: string, now: Date): Promise<boolean> {
    const s = this.sessions.get(sessionId);
    if (!s || s.revokedAt !== null) return false;
    s.revokedAt = now;
    s.revokeReason = reason;
    return true;
  }

  async revokeAllSessionsForUser(userId: string, reason: string, now: Date): Promise<number> {
    let count = 0;
    for (const s of this.sessions.values()) {
      if (s.userId === userId && s.revokedAt === null) {
        s.revokedAt = now;
        s.revokeReason = reason;
        count++;
      }
    }
    return count;
  }

  async createRefreshToken(token: RefreshTokenEntity): Promise<RefreshTokenEntity> {
    this.refreshTokens.set(token.tokenHash, { ...token });
    return { ...token };
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenEntity | null> {
    const t = this.refreshTokens.get(tokenHash);
    return t ? { ...t } : null;
  }

  async consumeRefreshTokenAtomically(
    tokenHash: string,
    replacedBy: string,
    now: Date,
  ): Promise<RefreshTokenEntity | null> {
    const t = this.refreshTokens.get(tokenHash);
    if (!t || t.consumedAt !== null || t.revokedAt !== null || t.expiresAt.getTime() <= now.getTime()) {
      return null;
    }
    t.consumedAt = now;
    t.replacedBy = replacedBy;
    return { ...t };
  }

  async revokeRefreshTokenFamily(familyId: string, now: Date): Promise<void> {
    for (const t of this.refreshTokens.values()) {
      if (t.familyId === familyId && t.revokedAt === null) {
        t.revokedAt = now;
      }
    }
  }

  async revokeAllRefreshTokensForUser(userId: string, now: Date): Promise<void> {
    for (const t of this.refreshTokens.values()) {
      if (t.userId === userId && t.revokedAt === null) {
        t.revokedAt = now;
      }
    }
  }

  async createActionToken(token: ActionTokenEntity): Promise<ActionTokenEntity> {
    this.actionTokens.set(token.tokenHash, { ...token });
    return { ...token };
  }

  async consumeActionTokenAtomically(
    tokenHash: string,
    purpose: ActionTokenPurpose,
    now: Date,
  ): Promise<ActionTokenEntity | null> {
    const t = this.actionTokens.get(tokenHash);
    if (!t || t.purpose !== purpose || t.consumedAt !== null || t.expiresAt.getTime() <= now.getTime()) {
      return null;
    }
    t.consumedAt = now;
    return { ...t };
  }

  async invalidateActionTokensForUser(
    userId: string,
    purpose: ActionTokenPurpose,
    now: Date,
  ): Promise<void> {
    for (const t of this.actionTokens.values()) {
      if (t.userId === userId && t.purpose === purpose && t.consumedAt === null) {
        t.consumedAt = now;
      }
    }
  }
}
