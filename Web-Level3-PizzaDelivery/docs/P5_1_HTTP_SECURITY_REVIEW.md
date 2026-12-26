# SLICECRAFT P5.1 — HTTP Security Review

**Target**: `OIBSIP/Web-Level3-PizzaDelivery` (`/api/v1` Express HTTP layer)  
**Scope**: Read-only audit of `app.ts`, `server.ts`, `routes/v1/index.ts`, `catalog.routes.ts`, `inventory.routes.ts`, `order.routes.ts`, `apiRateLimit.middleware.ts`, `auth.middleware.ts`, `csrf.middleware.ts`, `errorHandler.ts`, and `api.v1.test.ts`  
**Verdict**: **CONDITIONALLY ACCEPTED**

---

## 1. Verification Summary

| # | Control Area | Status | Notes |
| :---: | :--- | :---: | :--- |
| 1 | CORS origin, credentials & cookie compatibility | PASS | `origin === config.CLIENT_URL` with `credentials: true`, no wildcard (`*`), explicit `allowedHeaders` including `X-CSRF-Token`. |
| 2 | Authentication & fresh DB checks on protected routes | PASS | `createAuthenticateMiddleware` runs EdDSA JWT verification + live DB `User` and `Session` checks on every protected request; protected routes are not mounted if `authenticate` is absent. |
| 3 | RBAC & granular permission enforcement | PASS | `requireRole('admin')` and `requirePermission(...)` (`admin:catalog`, `admin:inventory`, `admin:orders`, `orders:create`, `orders:read_own`) enforced server-side. |
| 4 | CSRF on every cookie-authenticated mutation | PASS | Global `createOriginCheckMiddleware` + `requireCsrfToken` double-submit check on all `POST`/`PATCH` routes under `/orders`, `/admin/catalog`, `/admin/inventory`, `/admin/orders`. |
| 5 | Customer ownership isolation & admin data exposure | PASS | Customer `GET /orders` and `GET /orders/:orderId` scope by `req.auth!.user.id` (returning `404 ORDER_NOT_FOUND` for non-owned orders). |
| 6 | Rate-limit scope, bypasses & multi-instance limits | FINDINGS | See Findings **F-01** and **F-02** (in-memory store, IP-only keying, unthrottled read routes). |
| 7 | Strict validation & safe error responses | FINDING | Zod validation enforced on parameterized/body routes; `errorHandler.ts` masks internal errors/stacks in production. See Finding **F-03** for `413` handling. |
| 8 | Payment status cannot be set to `Received` via admin | PASS | `PATCH /api/v1/admin/orders/:orderId/status` delegates to `OrderService.transitionOrderStatus`, verified by test to return `403 PAYMENT_VERIFICATION_REQUIRED`. |
| 9 | No route bypasses P3/P4 business services | PASS | Routes receive only `CatalogService`, `InventoryService`, and `OrderService`; no repository or Mongoose model is accessed directly. |

---

## 2. Concrete Findings

### [F-01] Medium — In-Memory Rate-Limit Store & IP-Only Keying
- **Files / Lines**:
  - `server/src/common/middleware/apiRateLimit.middleware.ts:35-40`
  - `server/src/app.ts:38-40`
- **Impact**:
  1. `express-rate-limit` uses the default in-memory store without a shared backend (e.g., Redis). In multi-instance or clustered deployments, effective rate limits scale by the number of instances ($N \times \text{max}$) and reset on process restarts.
  2. None of the limiters (`catalogRead`, `orderQuote`, `orderCreate`, `adminWrite`) define a `keyGenerator`, so authenticated endpoints key solely by `req.ip`. An attacker rotating IPs can bypass per-account limits (e.g., `orderCreate` 20/15m) using a single account, while legitimate users behind shared NAT/CGNAT collide in the same bucket.
- **Required Correction**:
  - Configure a shared store (e.g., `rate-limit-redis` or MongoDB store) for multi-instance production deployments.
  - Key authenticated limiters (`orderQuote`, `orderCreate`, `adminWrite`) by `req.auth?.user.id ?? req.ip` (and ensure `TRUST_PROXY` is configured accurately when behind a reverse proxy).

---

### [F-02] Medium — Missing Rate Limiting on Customer & Admin Read Routes
- **Files / Lines**:
  - `server/src/modules/orders/order.routes.ts:54-82` (`GET /api/v1/orders`, `GET /api/v1/orders/:orderId`)
  - `server/src/modules/orders/order.routes.ts:93-122` (`GET /api/v1/admin/orders`, `GET /api/v1/admin/orders/:orderId`)
  - `server/src/modules/catalog/catalog.routes.ts:83-90,123-138,171-188` (`GET /api/v1/admin/catalog/categories`, `/ingredients`, `/pizzas`)
  - `server/src/modules/inventory/inventory.routes.ts:58-83` (`GET /api/v1/admin/inventory/low-stock`, `/movements`)
- **Impact**:
  - All authenticated customer and admin `GET` endpoints lack rate limiting. Because every request triggers per-request DB lookups in `createAuthenticateMiddleware` (`findUserById`, `findSessionById`) plus business queries, an authenticated account can flood these endpoints without throttling.
- **Required Correction**:
  - Add an authenticated read rate limiter (e.g., `authenticatedRead` in `apiRateLimit.middleware.ts`) and apply it to all customer and admin `GET` routes.

---

### [F-03] Low — Oversized JSON Payloads (`413`) Mapped to `500 INTERNAL_ERROR`
- **Files / Lines**:
  - `server/src/app.ts:61` (`express.json({ limit: '1mb' })`)
  - `server/src/common/middleware/errorHandler.ts:6-21` (`normalizeError`)
- **Impact**:
  - Requests exceeding the `1mb` JSON body limit throw `PayloadTooLargeError` (`status: 413`, `type: 'entity.too.large'`). `normalizeError` only normalizes `AppError`, `SyntaxError` (`status === 400`), and `CastError`, causing oversized payloads to return `500 INTERNAL_ERROR` and log as unexpected server errors.
- **Required Correction**:
  - Normalize `entity.too.large` / `status === 413` errors in `normalizeError` to `new AppError('Request payload too large', 413, 'PAYLOAD_TOO_LARGE')`.

---

### [F-04] Low — `requireVerifiedEmail` Not Enforced on Customer Order Routes
- **Files / Lines**:
  - `server/src/routes/v1/index.ts:63-71`
  - `server/src/modules/orders/order.routes.ts:22-52`
  - `server/src/modules/auth/auth.middleware.ts:115-125`
- **Impact**:
  - `/api/v1/orders` enforces `authenticate` and `requireActiveAccount`, but does not enforce `requireVerifiedEmail`. Authenticated accounts with `isEmailVerified: false` can request quotes and create orders (and `api.v1.test.ts:65` only tests with `isEmailVerified: true`).
- **Required Correction**:
  - Confirm product policy: if email verification is required before checkout, mount `requireVerifiedEmail` on `/api/v1/orders` (or on `POST /api/v1/orders`) and add a negative test for unverified accounts.

---

## 3. Verdict: **CONDITIONALLY ACCEPTED**

No Critical or High-severity vulnerabilities were found in authentication, RBAC, CSRF, CORS, ownership isolation, payment-status protection, or P3/P4 service delegation. Acceptance is conditional on addressing **F-01** and **F-02** (rate-limit keying, read-route coverage, and multi-instance store) and **F-03** (`413` error normalization), as well as confirming **F-04** (`requireVerifiedEmail` policy).
