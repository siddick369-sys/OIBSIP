# SLICECRAFT P5 — Express API Implementation Report

## 1. Summary
Implemented the `/api/v1` Express HTTP API layer on top of the existing P3.1 auth/RBAC middleware and P4 business services (`CatalogService`, `InventoryService`, `OrderService`) without rewriting P3/P4 business logic.

---

## 2. Files Changed / Added

### Modified
- `server/src/app.ts` — Passed `authenticate` middleware and optional `businessDeps` to `createV1Router`.
- `server/src/server.ts` — Wired `MongooseCatalogRepository`, `MongooseInventoryRepository`, and `MongooseOrderRepository` into `createApp`.
- `server/src/routes/v1/index.ts` — Mounted `/catalog`, `/orders`, `/admin/catalog`, `/admin/inventory`, and `/admin/orders` with auth, RBAC, and rate limiters.
- `server/src/common/middleware/validateRequest.ts` — Formatted `ZodError` issues into readable `400 VALIDATION_ERROR` messages.
- `server/src/common/middleware/errorHandler.ts` — Mapped malformed JSON `SyntaxError` to `400 INVALID_JSON` and Mongoose `CastError` to `400 INVALID_ID`; preserved production error masking.
- `server/src/modules/catalog/catalog.validators.ts` — Added strict Zod param (`categoryId`, `ingredientId`, `pizzaId`) and query schemas.
- `server/src/modules/inventory/inventory.validators.ts` — Added strict Zod param (`ingredientId`) and movement query schemas.
- `server/src/modules/orders/order.validators.ts` — Added strict Zod param (`orderId`) and customer/admin order list query schemas.
- `server/src/modules/orders/order.service.ts` — Added thin read/ownership helpers (`listCustomerOrders`, `getCustomerOrderById`, `listAdminOrders`, `getAdminOrderById`).

### Added
- `server/src/common/middleware/apiRateLimit.middleware.ts` — Endpoint-specific rate limiters (`catalogRead`, `orderQuote`, `orderCreate`, `adminWrite`).
- `server/src/modules/catalog/catalog.routes.ts` — Public read-only catalog router and admin catalog CRUD router.
- `server/src/modules/inventory/inventory.routes.ts` — Admin inventory adjustment, threshold, low-stock, and movement history router.
- `server/src/modules/orders/order.routes.ts` — Customer order router and admin order management router.
- `server/tests/api.v1.test.ts` — Route-level API integration tests (`7` tests).
- `docs/P5_IMPLEMENTATION_REPORT.md` — This report.

---

## 3. Routes Implemented (`/api/v1`)

### Public Catalog
- `GET /api/v1/catalog/categories` — Active categories only.
- `GET /api/v1/catalog/ingredients` — Active ingredients only (optional `category` filter).
- `GET /api/v1/catalog/pizzas` — Active pizzas only (optional `categorySlug`, `featured` filters).

### Customer Orders (Authenticated + Active Account + RBAC)
- `POST /api/v1/orders/quote` — `orders:create`, CSRF, server-side quote calculation.
- `POST /api/v1/orders` — `orders:create`, CSRF, rate-limited, server-calculated pricing & idempotency.
- `GET /api/v1/orders` — `orders:read_own`, lists authenticated customer's own orders only.
- `GET /api/v1/orders/:orderId` — `orders:read_own`, returns `404 ORDER_NOT_FOUND` if missing or owned by another user.

### Admin (`authenticate` + `requireActiveAccount` + `requireRole('admin')` + specific `requirePermission`)
- **Catalog (`admin:catalog`)**:
  - `GET /api/v1/admin/catalog/categories`
  - `POST /api/v1/admin/catalog/categories` (CSRF)
  - `PATCH /api/v1/admin/catalog/categories/:categoryId` (CSRF)
  - `GET /api/v1/admin/catalog/ingredients`
  - `POST /api/v1/admin/catalog/ingredients` (CSRF)
  - `PATCH /api/v1/admin/catalog/ingredients/:ingredientId` (CSRF; rejects `stockQuantity`)
  - `GET /api/v1/admin/catalog/pizzas`
  - `POST /api/v1/admin/catalog/pizzas` (CSRF)
  - `PATCH /api/v1/admin/catalog/pizzas/:pizzaId` (CSRF)
- **Inventory (`admin:inventory`)**:
  - `POST /api/v1/admin/inventory/adjustments` (CSRF, idempotent)
  - `PATCH /api/v1/admin/inventory/ingredients/:ingredientId/threshold` (CSRF)
  - `GET /api/v1/admin/inventory/low-stock`
  - `GET /api/v1/admin/inventory/movements`
- **Orders (`admin:orders`)**:
  - `GET /api/v1/admin/orders`
  - `GET /api/v1/admin/orders/:orderId`
  - `PATCH /api/v1/admin/orders/:orderId/status` (CSRF; blocks `Received` without payment verification)

---

## 4. Security Controls
- **Per-Request Auth**: Reuses `createAuthenticateMiddleware` (EdDSA/Ed25519 JWT + fresh DB `User` and `Session` checks on every protected request).
- **Server-Side RBAC**: `requireRole('admin')` and granular `requirePermission(...)` enforced server-side on all customer and admin routes.
- **Customer Ownership Isolation**: `GET /api/v1/orders` scopes by `req.auth.user.id`; `GET /api/v1/orders/:orderId` returns `404` for non-owned orders.
- **Input Validation**: Strict Zod validation (`.strict()`) on body, query, and path params; rejects client-supplied `totalInr`, `unitPriceInr`, `status`, and `stockQuantity`.
- **CORS & CSRF**: CORS restricted to `config.CLIENT_URL`; `createOriginCheckMiddleware` + `requireCsrfToken` enforced on cookie-authenticated mutations.
- **Rate Limiting & Safe Errors**: `express-rate-limit` applied to catalog reads, order quotes/creates, and admin writes; production error handler masks internal errors and omits stack traces.

---

## 5. Tests & Exact Results

| Check | Scope | Result | Details |
| :--- | :--- | :---: | :--- |
| `npm run typecheck` (`server/`) | TypeScript (`tsc --noEmit`) | PASS | Exit code `0` |
| `npm test` (`server/`) | Unit + Supertest In-Memory (`vitest run`) | PASS | `8` files, `44` tests passed (`37` existing + `7` new in `tests/api.v1.test.ts`), exit code `0` |
| `npm run build` (`server/`) | TypeScript build (`tsc -p tsconfig.json`) | PASS | Exit code `0` |
| `git diff --check` | Whitespace / conflict markers | PASS | Exit code `0` |

---

## 6. MongoDB Replica-Set Test Coverage
- **Status**: **NOT EXECUTED (`0` live MongoDB tests)**. All `44` tests ran against `InMemoryAuthRepository` and `InMemoryBusinessStore`.
- **Exact Blocker**:
  1. `mongod` is not installed locally in the environment.
  2. Installing `mongodb-memory-server@12.1.0` (`npm install -D mongodb-memory-server`) hung indefinitely (>3 minutes) during `node ./postinstall.js` while attempting to download the MongoDB Windows binary, so the installation was aborted to keep dependencies clean.
- **Required Setup**: Provision a local/Docker single-node MongoDB replica set (`rs.initiate()`) or pre-cache the `mongodb-memory-server` binary (`MONGOMS_DOWNLOAD_DIR`), then run integration tests targeting `MongoMemoryReplSet` / `MONGO_URI_TEST` for transaction rollback, unique partial indexes, concurrent order idempotency, and inventory deduction/reversal.

---

## 7. Remaining Risks
1. **Unverified Live MongoDB Transactions & Partial Indexes**: `MongooseInventoryRepository` and `MongooseOrderRepository` `withTransaction` + partial unique indexes (`uniq_payment_razorpay_order_id`, `uniq_payment_razorpay_payment_id`) have not yet been executed against a live `mongod` replica set.
2. **P6 Payment Gateway Integration**: `RazorpayPaymentVerifier` is deferred to P6 (Razorpay TEST mode only).

---

## 8. Verdict: **CONDITIONALLY ACCEPTED**
The Express `/api/v1` API layer, RBAC/CSRF/CORS/rate-limiting controls, Zod validation, and `44` automated tests pass cleanly. Full acceptance remains conditional on executing live MongoDB replica-set integration tests in an environment with `mongod` or a pre-cached `mongodb-memory-server` binary.
