# P3.1 Security Test Report (`docs/P3_1_SECURITY_TEST_REPORT.md`)

## 1. Executed Commands & Results

| Target | Command | Result | Details |
| :--- | :--- | :---: | :--- |
| Server TypeScript | `npm run typecheck` | **PASS** | Exit `0` |
| Server Tests | `npm test` (`vitest run`) | **PASS** | `4` files, `22/22` tests passed in `3.62s` |
| Server Build | `npm run build` | **PASS** | Exit `0`, emits `dist/server.js` |
| Client TypeScript | `npm run typecheck` | **PASS** | Exit `0` |
| Client Build | `npm run build` | **PASS** | Exit `0`, `2,305` modules transformed in `8.29s` |
| Git Hygiene | `git diff --check` | **PASS** | Exit `0` |

## 2. Test Classification

### Unit Tests (`server/tests/config.test.ts` — 6 tests)
- Validates production env parsing, `API_PREFIX` normalization, missing `CLIENT_URL`, missing `MONGODB_URI`, invalid URI scheme, missing production `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEY`, and test defaults.

### Integration Tests with Mocked DB Readiness (`server/tests/health.test.ts` — 3 tests)
- Verifies `/health/live` (`200`), `/health/ready` (`200`/`503`), and `/health` (`200`/`503`).

### Integration Tests for Express Security (`server/tests/security.test.ts` — 5 tests)
- Verifies Helmet headers, `X-Request-Id`, strict CORS, `404 NOT_FOUND`, `400 VALIDATION_ERROR`, and production error redaction.

### Security & Concurrency Integration Tests (`server/tests/auth.security.test.ts` — 8 tests — `InMemoryAuthRepository`, NOT live MongoDB)
1. Rejects client-supplied `role: 'admin'` during registration (`400 VALIDATION_ERROR`).
2. Verifies `sc_access` & `sc_refresh` cookies are `HttpOnly` (`sc_refresh` scoped to `Path=/api/v1/auth`) and `sc_csrf` is readable.
3. Rejects missing, malformed, wrong-algorithm (`HS256`), wrong-issuer, wrong-audience, wrong-type (`refresh`), and expired access tokens (`401`).
4. **Per-request DB verification:** proves successive protected requests re-check DB state — session revocation (`401 SESSION_REVOKED`), account suspension (`403 ACCOUNT_DISABLED`), and `securityVersion` bump (`401 SECURITY_VERSION_MISMATCH`) take effect immediately.
5. **Refresh rotation & reuse detection:** valid rotation issues fresh tokens; reusing the old token triggers `401 REFRESH_TOKEN_REUSED` and revokes the entire family + session.
6. **Concurrent double refresh:** `Promise.all([refresh, refresh])` guarantees exactly one `200` and one `401`.
7. **CSRF & Origin check:** rejects missing `X-CSRF-Token` (`403 CSRF_TOKEN_INVALID`) and unauthorized `Origin` (`403`).
8. **RBAC, email verification & password reset:** enforces `requireVerifiedEmail`, `requireRole('admin')`, single-use verification token, immediate DB role promotion reflection, `logout-all` session invalidation, and password reset session revocation.

### Not Executed in This Environment
- Live MongoDB Atlas / local `mongod` integration tests (`mongod` not installed locally, no Atlas cluster created).
- Live HTTPS email delivery (`EMAIL_API_PROVIDER=none`).
