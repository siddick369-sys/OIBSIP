# P3.1 Session Security (`docs/P3_1_SESSION_SECURITY.md`)

1. **Mandatory Live Session Lookup:** Every protected request queries both `User` and `Session` from the repository. Neither JWT validity alone nor any frontend state can authorize access.
2. **Immediate Invalidation Triggers:**
   - Explicit logout (`POST /api/v1/auth/logout`)
   - Global logout (`POST /api/v1/auth/logout-all`) — revokes all sessions + bumps `securityVersion`
   - Password change or reset — revokes all sessions + bumps `securityVersion`
   - Account disabled/suspended (`isActive === false || isSuspended === true`)
   - Refresh token reuse detection — revokes entire `familyId` and associated `Session`
3. **Atomic Concurrency Protection:** `consumeRefreshTokenAtomically()` executes a conditional single-document update (`consumedAt === null && revokedAt === null && expiresAt > now`). Two simultaneous refreshes with the same token cannot both succeed; the loser triggers reuse revocation.
4. **Explicit Expiration Enforcement:** MongoDB TTL indexes clean up expired records asynchronously only; every auth check explicitly compares `idleExpiresAt > now`, `absoluteExpiresAt > now`, and `expiresAt > now`.
