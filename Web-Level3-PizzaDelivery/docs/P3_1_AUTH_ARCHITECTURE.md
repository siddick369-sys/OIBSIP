# P3.1 Authentication Architecture (`docs/P3_1_AUTH_ARCHITECTURE.md`)

## Core Design
- **Asymmetric Access Tokens:** `EdDSA` (`Ed25519`) JWT via `jose`, max TTL `10 min` (`600s`), stored exclusively in `HttpOnly` cookie `sc_access`.
- **Opaque Refresh Tokens:** 256-bit random (`crypto.randomBytes(32).toString('base64url')`), stored in DB exclusively as `SHA-256` hash (`RefreshToken`), delivered in `HttpOnly` cookie `sc_refresh` scoped to `Path=/api/v1/auth`.
- **Password Hashing:** Node.js built-in `crypto.scrypt` (`N=16384, r=8, p=1, keylen=64`, random 16-byte salt, `timingSafeEqual`). Chosen for zero native C++ addon build risk on Node 24 Windows and Render Free while remaining a memory-hard KDF.
- **Per-Request Server Verification:** `createAuthenticateMiddleware` executes all 15 cryptographic + live DB account/session checks on **every** protected request with **no caching**, ensuring instant revocation, suspension, and role-change enforcement.
- **Repository Abstraction:** `AuthRepository` decouples business/security logic from Mongoose (`MongooseAuthRepository`), enabling deterministic testing via `InMemoryAuthRepository` without fabricating live MongoDB claims.
- **Email Service:** Configurable HTTPS API provider (`resend` / `none`). Never logs tokens or reset links; never simulates sending when unconfigured.
