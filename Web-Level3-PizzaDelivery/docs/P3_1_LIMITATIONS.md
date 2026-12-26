# P3.1 Limitations (`docs/P3_1_LIMITATIONS.md`)

1. **No Live MongoDB Integration Test Executed:** `mongod`/`mongosh` are absent locally and no Atlas URI is configured. All P3.1 tests execute against `InMemoryAuthRepository` (atomic semantics mirrored, NOT a live MongoDB proof).
2. **Email Delivery Provider Not Configured:** `EMAIL_API_PROVIDER=none` by default; `email.service.ts` explicitly reports `EMAIL_PROVIDER_NOT_CONFIGURED` rather than simulating delivery.
3. **Cross-Site Cookie Constraints (Vercel ↔ Render):** Separate apex domains may restrict `SameSite=None; Secure` cookies in privacy-hardened browsers; custom same-site subdomains or a reverse proxy are recommended for production.
4. **Password Hashing Algorithm Note:** Node built-in `crypto.scrypt` (`N=16384, r=8, p=1`) is used instead of the native C++ `argon2` addon to eliminate native compilation failures on Node 24 Windows / Render Free.
5. **Distributed Rate Limiting:** `express-rate-limit` uses in-memory store (sufficient for single-instance Render Free; requires Redis/shared store for multi-instance scaling).
