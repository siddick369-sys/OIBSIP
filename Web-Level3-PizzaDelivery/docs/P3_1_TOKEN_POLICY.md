# P3.1 Token Policy (`docs/P3_1_TOKEN_POLICY.md`)

| Token | Format & Algorithm | Max Lifetime | Storage | Claims / Hash | Rotation / Revocation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Access Token** (`sc_access`) | JWT `EdDSA` (`Ed25519`) | `10 min` (`600s`) | `HttpOnly` cookie (`Path=/`) | `sub`, `sid`, `sv`, `iss`, `aud`, `iat`, `exp`, `jti`, `typ: 'access'` | Re-verified cryptographically + DB session/user check on every request |
| **Refresh Token** (`sc_refresh`) | Opaque 32-byte random (`base64url`) | `14 days` absolute, `7 days` idle | `HttpOnly` cookie (`Path=/api/v1/auth`), DB stores `SHA-256` hash only | `familyId`, `sessionId`, `userId`, `issuedAt`, `expiresAt`, `consumedAt`, `revokedAt`, `replacedBy` | Mandatory atomic single-use rotation; reuse triggers full family + session revocation |
| **CSRF Token** (`sc_csrf`) | Opaque 24-byte random | Matches session | Readable cookie (`HttpOnly: false`) + `X-CSRF-Token` header | Double-submit constant-time compare | Rotated on login and refresh |
| **Email Verify / Password Reset** | Opaque 32-byte random | `24h` verify / `1h` reset | DB stores `SHA-256` hash only (`ActionToken`) | `purpose`, `expiresAt`, `consumedAt` | Single-use atomic consumption; reset revokes all sessions + bumps `securityVersion` |

## Cross-Site Deployment Note (Vercel ↔ Render)
When Vercel and Render operate on separate domains, browsers enforce strict third-party cookie policies even with `SameSite=None; Secure`. For maximum browser reliability, configure custom same-site subdomains (e.g., `app.example.com` and `api.example.com`) or a reverse proxy in a future deployment phase. No fallback to `localStorage` is implemented.
