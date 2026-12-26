---
trigger: model_decision
description: JWT, session, refresh rotation, and RBAC rules for SLICECRAFT authentication.
---

# Authentication & Session Rules
- Access tokens: `EdDSA` (`Ed25519`) via `jose`, max `600s` TTL, `HttpOnly` cookie `sc_access`. Verify `alg`, `iss`, `aud`, `exp`, `iat`, `typ: 'access'`, `sub`, `sid`, `sv`.
- Per-request middleware (`authenticate`) must verify `User` (`isActive && !isSuspended`), `Session` (`!revokedAt`, `idleExpiresAt > now`, `absoluteExpiresAt > now`), and `securityVersion` in DB on every call.
- Refresh tokens: opaque 32-byte random, SHA-256 hashed in DB, atomic single-use rotation; reuse revokes entire `familyId` and `Session`.
- Never trust client-supplied `role`; enforce `requireRole` / `requirePermission` server-side.
