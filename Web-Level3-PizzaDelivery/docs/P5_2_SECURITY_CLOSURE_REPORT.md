# SLICECRAFT P5.2 — HTTP Security Closure Report

**Target**: `OIBSIP/Web-Level3-PizzaDelivery` (`/api/v1` Express HTTP layer)  
**Baseline**: [P5_1_HTTP_SECURITY_REVIEW.md](./P5_1_HTTP_SECURITY_REVIEW.md)  
**Verdict**: **ACCEPTED** (single-instance deployment; shared rate-limit store remains a multi-instance deployment prerequisite)

---

## 1. Findings Resolved (F-01 to F-04)

| ID | Severity | Resolution | Files Changed |
| :--- | :--- | :--- | :--- |
| **F-01** | Medium | Added `authenticatedKeyGenerator` keying authenticated limiters (`authenticatedRead`, `orderQuote`, `orderCreate`, `adminWrite`) by `user:<id>`, falling back to `express-rate-limit`'s IPv6-safe `ipKeyGenerator(req.ip)`. Documented default in-memory store as single-instance only. | `server/src/common/middleware/apiRateLimit.middleware.ts` |
| **F-02** | Medium | Added `authenticatedRead` limiter (120 req/min, user-keyed) and applied it to all customer and admin `GET` routes without double-limiting `POST`/`PATCH` routes. Preserved IP-keyed `catalogRead` on public catalog routes. | `server/src/common/middleware/apiRateLimit.middleware.ts`, `server/src/routes/v1/index.ts`, `server/src/modules/orders/order.routes.ts`, `server/src/modules/catalog/catalog.routes.ts`, `server/src/modules/inventory/inventory.routes.ts` |
| **F-03** | Low | Normalized `entity.too.large` / `status === 413` errors in `normalizeError` to `AppError('Request payload too large', 413, 'PAYLOAD_TOO_LARGE')`. | `server/src/common/middleware/errorHandler.ts` |
| **F-04** | Low | Mounted `requireVerifiedEmail` on `POST /api/v1/orders/quote` and `POST /api/v1/orders` while preserving public catalog access and verified-user checkout behavior. | `server/src/modules/orders/order.routes.ts` |

---

## 2. Regression Tests Added

File: `server/tests/api.v1.test.ts`

1. **Per-user rate-limit keying & authenticated `GET` rate limiting (F-01, F-02)**:
   - Verifies two authenticated users from the same IP have independent `orderCreate` buckets (User A hits `429 RATE_LIMITED` after 20 requests; User B is unaffected).
   - Verifies customer `GET /api/v1/orders` and admin `GET /api/v1/admin/inventory/low-stock` enforce `authenticatedRead` (`429 RATE_LIMITED` after 120 requests).
   - Verifies public `GET /api/v1/catalog/categories` remains accessible (`200`).
2. **Oversized JSON payload handling (F-03)**:
   - Verifies JSON payloads exceeding `1mb` return `413 PAYLOAD_TOO_LARGE`.
3. **Email verification enforcement on order quote & creation (F-04)**:
   - Verifies unverified accounts (`isEmailVerified: false`) receive `403 EMAIL_NOT_VERIFIED` on `POST /api/v1/orders/quote` and `POST /api/v1/orders`, while public `GET /api/v1/catalog/pizzas` remains `200`.

---

## 3. Validation Results

All checks executed in `server/` (and repo root for `git diff --check`) after final edits:

| Check | Command | Scope / Environment | Result |
| :--- | :--- | :--- | :--- |
| Focused API tests | `npx vitest run tests/api.v1.test.ts` | In-memory repositories + Supertest | **PASS** (1 file, 10/10 tests) |
| TypeScript typecheck | `npm run typecheck` | `tsc --noEmit` | **PASS** |
| Full test suite | `npm test` | Unit & in-memory integration tests (`vitest run`) | **PASS** (8 files, 47/47 tests) |
| Build | `npm run build` | `tsc -p tsconfig.json` | **PASS** |
| Diff hygiene | `git diff --check` | Working tree whitespace/conflict check | **PASS** |

*Note: Tests use in-memory repositories and mocked email service; no live MongoDB, Redis, or external payment/email service verification was performed.*

---

## 4. Unresolved Limitations

- **Single-instance rate-limit store**: `express-rate-limit` continues to use the default in-memory store (no Redis or external store added per P5.2 scope). Multi-instance or clustered production deployments will require a shared store (e.g., `rate-limit-redis` or a MongoDB store) to enforce global limits across instances.

---

## 5. Final Verdict

**ACCEPTED** — Findings **F-01** through **F-04** are closed with minimal, verified changes and passing test/build validation.
