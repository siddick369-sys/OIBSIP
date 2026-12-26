# SLICECRAFT — P4.2 Business Integrity Remediation Report

## 1. Findings Resolved / Unresolved

### Resolved
1. **Payment Monetary Unit, INR Currency & Verification Boundary (P4.1 FAIL -> RESOLVED)**:
   - Clarified and documented that `*Inr` fields (`subtotalInr`, `deliveryFeeInr`, `totalInr`, `payment.amountInr`) store **INR rupees** (2-decimal max precision) while Razorpay gateway amounts use **paise** (`Math.round(amountInr * 100)`).
   - Added `currency: 'INR'` (enum `['INR']`) to `OrderPaymentSnapshot` and `orderPaymentSnapshotSchema`.
   - Added `RazorpayPaymentVerifier` boundary (`fetchTestPayment`). `OrderService.verifyTestPayment` now rejects verification with `503 PAYMENT_VERIFIER_UNAVAILABLE` if no server-side verifier is wired (never trusting HMAC alone for amount, currency, or capture), and rejects mismatched `currency`, `amountPaise`, `mode !== 'TEST'`, or uncaptured status (`status !== 'captured'`).
2. **Duplicate Key (`E11000`) & Idempotency Safety (P4.1 FAIL -> RESOLVED)**:
   - Added `server/src/common/errors/mongoErrors.ts` (`isMongoDuplicateKeyError`, `isDuplicateKeyOnField`) without swallowing unrelated DB errors.
   - `OrderService.createOrder` catches `E11000` on `idempotencyKey` (re-fetches and returns existing order) and retries `orderNumber` collisions up to `MAX_ORDER_NUMBER_RETRIES = 3`.
   - `CatalogService` maps `E11000` on `slug` to `409 DUPLICATE_SLUG` across create/update methods.
   - `InventoryService.adjustStock` verifies replay payload consistency (`ingredientId`, `type`, `delta`, `reason` -> `409 IDEMPOTENCY_KEY_CONFLICT` on mismatch) and handles concurrent `E11000` on `idempotencyKey`.
   - `InMemoryBusinessStore` repositories now enforce matching `E11000` uniqueness constraints (`slug`, `orderNumber`, `(userId, idempotencyKey)`, `payment.razorpayOrderId`, `payment.razorpayPaymentId`, `StockMovement.idempotencyKey`).
3. **Payment Indexes & Payment Status Sync (P4.1 WARNING -> RESOLVED)**:
   - Replaced non-unique `payment.razorpayOrderId` index with unique partial indexes (`$type: 'string'`) for both `payment.razorpayOrderId` (`uniq_payment_razorpay_order_id`) and `payment.razorpayPaymentId` (`uniq_payment_razorpay_payment_id`).
   - `OrderService.transitionOrderStatus` now syncs `payment.status` to `'Failed'` / `'Cancelled'` for unpaid `Pending Payment` orders, while preserving `'Paid (Test Mode)'` when cancelling an already-paid order (reversing inventory only, not treating cancellation as a refund).
4. **Schema & Precision Integrity (P4.1 WARNING -> RESOLVED)**:
   - `OrderModel` rejects empty `items` arrays at schema level.
   - `StockMovementModel` rejects `delta === 0` at schema level and blocks updates/deletes via Mongoose pre-hooks.
   - `catalog.validators.ts` and `inventory.validators.ts` enforce 2-decimal INR and 3-decimal quantity precision.
   - Documented custom pizza `quantityPerPizza: 1` (portioned `pcs`) assumption in `order.types.ts` and `order.service.ts`.

### Unresolved / Deferred
- **Live MongoDB Replica-Set Integration Tests**: Not executed (no MongoDB replica set or `mongodb-memory-server` installed in `server/package.json`).
- **Live Razorpay TEST Gateway Retrieval**: `RazorpayPaymentVerifier` is defined and enforced; concrete HTTP/SDK implementation is deferred to P6.

---

## 2. Files Changed

- `server/src/common/errors/mongoErrors.ts` (created)
- `server/src/modules/orders/order.types.ts`
- `server/src/modules/orders/models/order.model.ts`
- `server/src/modules/orders/order.repository.ts`
- `server/src/modules/orders/order.service.ts`
- `server/src/modules/catalog/catalog.service.ts`
- `server/src/modules/catalog/catalog.validators.ts`
- `server/src/modules/inventory/inventory.service.ts`
- `server/src/modules/inventory/inventory.validators.ts`
- `server/src/modules/inventory/models/stockMovement.model.ts`
- `server/tests/helpers/inMemoryBusinessRepo.ts`
- `server/tests/catalog.inventory.test.ts`
- `server/tests/orders.integrity.test.ts`
- `docs/P4_2_REMEDIATION_REPORT.md` (created)

---

## 3. Tests Executed & Exact Results

- `npm run typecheck` (`tsc --noEmit`): **PASS** (exit `0`).
- `npm test` (`vitest run`): **PASS** (`7` test files, `37` tests passed, exit `0`), including:
  - `tests/catalog.inventory.test.ts`: `6` passed (in-memory + Mongoose `validateSync()`).
  - `tests/orders.integrity.test.ts`: `6` passed (in-memory + test `RazorpayPaymentVerifier` stub + Mongoose `validateSync()`).
  - `tests/config.test.ts` (`6`), `tests/health.test.ts` (`3`), `tests/security.test.ts` (`5`), `tests/auth.closure.test.ts` (`3`), `tests/auth.security.test.ts` (`8`).

---

## 4. MongoDB Replica-Set Coverage

- **Coverage Status:** **In-memory only** (`InMemoryBusinessStore` + Mongoose schema `validateSync()`). **0** tests ran against a real MongoDB replica set.
- **Minimal Setup Needed:** Install `mongodb-memory-server` as a devDependency (`MongoMemoryReplSet`) or provision a local/Docker single-node MongoDB replica set (`rs.initiate()`) with `MONGO_URI_TEST` to verify `ClientSession.withTransaction`, `E11000` partial unique indexes, and `WriteConflict` behavior.

---

## 5. Remaining P6 Payment Integration Requirements

1. Implement a `RazorpayPaymentVerifier` backed by Razorpay TEST API (`rzp_test_*` key enforcement, server-to-server order/payment fetch verifying `amount`, `INR`, `captured`, and `TEST` mode).
2. Wire Razorpay TEST order creation (`attachRazorpayOrderId`) and webhook/refund reconciliation for post-capture insufficient-stock or paid-order cancellations.

---

## 6. Final Verdict: **CONDITIONALLY ACCEPTED**

All P4.1 code-level `FAIL` and `WARNING` findings are resolved and verified by `typecheck` and `37` passing tests. Full acceptance remains conditional on running MongoDB replica-set integration tests and wiring live Razorpay TEST verification in P6.
