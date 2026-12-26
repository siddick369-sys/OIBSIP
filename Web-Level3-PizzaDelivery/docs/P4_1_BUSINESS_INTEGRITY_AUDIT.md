# SLICECRAFT — P4.1 Business Integrity Audit

**Scope:** Read-only audit of P4 (`catalog`, `inventory`, `orders`, P4 tests, and `docs/P4_DATA_MODEL_DESIGN.md`).  
**Verification Run:** `npm run typecheck` (`tsc --noEmit`, exit `0`) and `npx vitest run tests/catalog.inventory.test.ts tests/orders.integrity.test.ts` (`2` files, `9` tests passed in-memory, exit `0`).

---

## 1. Payment

| Check | Status | File & Lines | Impact | Required Correction |
| :--- | :--- | :--- | :--- | :--- |
| HMAC signature verification & constant-time comparison | **PASS** | `server/src/modules/orders/order.service.ts:30-53` | Uses `crypto.createHmac('sha256', secret)` on `razorpayOrderId\|razorpayPaymentId`, length guard, and `crypto.timingSafeEqual`. | None (optionally normalize/decode hex consistently if uppercase hex is ever passed). |
| Correct order/payment association | **WARNING** | `server/src/modules/orders/order.service.ts:133-143,155-158,178-180`; `server/src/modules/orders/models/order.model.ts:108` | `verifyTestPayment` checks `order.userId === userId` and `razorpayOrderId` match, and `markPaymentVerifiedAtomically` filters on both. However, `payment.razorpayOrderId` is only `{ sparse: true }` (not `unique`) and `payment.razorpayPaymentId` is unindexed, so two orders could be linked to the same Razorpay ID. | Make `payment.razorpayOrderId` and `payment.razorpayPaymentId` unique partial indexes (`$type: 'string'`) in `order.model.ts`. |
| Amount and INR currency verification | **FAIL** | `server/src/modules/orders/models/order.model.ts:57-69`; `server/src/modules/orders/order.types.ts:57-66`; `server/src/modules/orders/order.service.ts:149-222` | `OrderPaymentSnapshot` has no `currency` field, and `verifyTestPayment` never verifies paid amount (`order.payment.amountInr === order.totalInr` / Razorpay paise) or `'INR'` currency. A mismatched or tampered Razorpay order amount/currency would still mark the order paid and deduct stock. | Add `currency: 'INR'` (enum `['INR']`) to `OrderPaymentSnapshot` / `order.model.ts`, and verify both `amountInr` (paise) and `'INR'` currency in `verifyTestPayment` before marking paid. |
| TEST mode enforced server-side | **PASS** | `server/src/modules/orders/models/order.model.ts:60`; `server/src/modules/orders/order.service.ts:120`; `server/src/modules/orders/order.validators.ts:44-50` | `mode: 'TEST'` is hardcoded on creation, enforced by Mongoose enum, and `.strict()` validators reject client overrides. | In P6, also validate that the configured Razorpay key ID starts with `rzp_test_`. |
| Payment replay & conflicting payment handling | **WARNING** | `server/src/modules/orders/order.service.ts:160-176,224-290` | Same-ID replay returns the verified order idempotently; conflicting `razorpayPaymentId` on a `Received` order is rejected with `409`. However, `transitionOrderStatus` to `Failed` or `Cancelled` never updates `payment.status` (remains `'Pending'` or `'Paid (Test Mode)'`), and no `markPaymentFailed` flow exists. | Update `payment.status` (`'Failed'` / `'Cancelled'`) when transitioning `Pending Payment` orders, and define refund/reconciliation handling for paid cancellations. |
| Stock deduction coordinated with payment state | **PASS** | `server/src/modules/orders/order.service.ts:195-221` | `markPaymentVerifiedAtomically` and `InventoryService.deductForOrder` execute in the same `withTransaction` block; stock failure rolls back payment verification. *(Note: in P6, handle customer refund if stock depletes after Razorpay capture.)* | None for P4; handle post-capture insufficient-stock refund in P6. |

---

## 2. Inventory

| Check | Status | File & Lines | Impact | Required Correction |
| :--- | :--- | :--- | :--- | :--- |
| Atomic conditional stock updates | **PASS** | `server/src/modules/inventory/inventory.repository.ts:120-141` | `adjustIngredientStockAtomically` uses `findOneAndUpdate` with `stockQuantity: { $gte: Math.abs(delta) }` for negative deltas. | None. |
| No negative stock under concurrency | **PASS** | `server/src/modules/catalog/models/ingredient.model.ts:31`; `server/src/modules/inventory/inventory.repository.ts:125-133` | Schema `min: 0` + atomic `$gte` filter prevent negative `stockQuantity` under concurrent deductions. | None. |
| StockMovement and stock update in same transaction | **PASS** | `server/src/modules/inventory/inventory.service.ts:22-75,92-144,160-201` | `adjustStock`, `deductForOrder`, and `reverseForOrder` run both `adjustIngredientStockAtomically` and `createStockMovement` in `withTransaction` using the same `ClientSession`. | None. |
| Deduction/reversal idempotency | **WARNING** | `server/src/modules/inventory/inventory.service.ts:23-38,97-102,164-169` | `deductForOrder` (`order-deduct:<orderId>:<ingredientId>`) and `reverseForOrder` (`order-reverse:<orderId>:<ingredientId>`) check idempotency keys before mutating. However, `adjustStock` returns an existing movement for a matching `idempotencyKey` without verifying `ingredientId`/`type`/`delta` match, and concurrent identical keys trigger unhandled `E11000`. | Validate payload equality on `adjustStock` idempotency replay and handle `E11000` on `StockMovement.idempotencyKey`. |
| Cancellation & retry behavior | **PASS** | `server/src/modules/orders/order.service.ts:252-289` | `transitionOrderStatus` atomically sets `status: 'Cancelled'` + `inventoryDeducted: false` and calls `reverseForOrder` in one transaction. Failure rolls back cleanly for retry; terminal `Cancelled` blocks duplicate reversal. | None (see Payment #5 for `payment.status` sync). |

---

## 3. Data Integrity

| Check | Status | File & Lines | Impact | Required Correction |
| :--- | :--- | :--- | :--- | :--- |
| Immutable order snapshots | **WARNING** | `server/src/modules/orders/models/order.model.ts:32-55,88`; `server/src/modules/orders/order.service.ts:95-130` | `OrderItemSnapshot` and `OrderIngredientSnapshot` embed prices/quantities at creation, and `OrderRepository` exposes no item/price mutation methods. Minor gap: `orderSchema.items` allows an empty array `[]` at the Mongoose layer. | Add a Mongoose validator on `orderSchema.items` requiring `v.length >= 1`. |
| Append-only `StockMovement` | **WARNING** | `server/src/modules/inventory/models/stockMovement.model.ts:26,34`; `server/src/modules/inventory/inventory.repository.ts:7-37` | `updatedAt: false` and repository API is create/read-only. However, no Mongoose pre-hooks block `updateOne`/`deleteOne` at the ODM layer, and `delta` has no schema check against `0`. | Add Mongoose pre-hooks rejecting updates/deletes on `StockMovementSchema` and validate `delta !== 0`. |
| Valid quantity units & numeric constraints | **WARNING** | `server/src/modules/catalog/catalog.types.ts:4`; `server/src/modules/catalog/catalog.validators.ts:24-27,40,50`; `server/src/modules/orders/order.service.ts:384-391` | `INGREDIENT_UNITS` enum is enforced in Zod and Mongoose. However, `priceInr`, `stockQuantity`, and `delta` allow arbitrary IEEE-754 floats (risking precision drift in `$gte` and `previousQuantity = stockQuantity - delta`), and custom pizzas hardcode `quantityPerPizza: 1` regardless of ingredient `unit`. | Enforce integer or fixed-precision rounding on INR amounts and stock quantities; document or validate `unit === 'pcs'` (or portion size) for custom pizza ingredients. |
| Unique indexes & partial index filters | **WARNING** | `server/src/modules/inventory/models/stockMovement.model.ts:40-46`; `server/src/modules/orders/models/order.model.ts:83,108-115` | `slug`, `orderNumber`, `StockMovement.idempotencyKey` (`$type: 'string'`), and `Order { userId, idempotencyKey }` (`$type: 'string'`) are properly indexed. `payment.razorpayOrderId` is not unique and `payment.razorpayPaymentId` is unindexed. | Add unique partial indexes (`$type: 'string'`) for `payment.razorpayOrderId` and `payment.razorpayPaymentId`. |
| Duplicate key error handling | **FAIL** | `server/src/modules/orders/order.service.ts:85-130,459-463`; `server/src/modules/catalog/catalog.service.ts:22-28,48-54,77-94`; `server/src/modules/inventory/inventory.service.ts:23-68` | Check-then-insert patterns (`findOrderByIdempotencyKey` -> `createOrder`, `find*BySlug` -> `create*`) do not catch MongoDB `E11000` (`code === 11000`). Concurrent duplicates crash with unhandled `MongoServerError` instead of returning the existing idempotent order or a `409 AppError`. | Catch `E11000` in repositories/services: return existing order on `(userId, idempotencyKey)` collision, retry `orderNumber` collision, and map slug conflicts to `409 DUPLICATE_SLUG`. |

---

## 4. Concurrency

| Check | Status | File & Lines | Impact | Required Correction |
| :--- | :--- | :--- | :--- | :--- |
| Duplicate order creation | **FAIL** | `server/src/modules/orders/order.service.ts:85-130`; `server/tests/helpers/inMemoryBusinessRepo.ts:330-342` | Concurrent `createOrder` calls with the same `(userId, idempotencyKey)` race past `findOrderByIdempotencyKey` and fail with raw `E11000` in MongoDB; `InMemoryOrderRepository` does not enforce this uniqueness at all. | Catch `E11000` on `(userId, idempotencyKey)` in `OrderService.createOrder` and re-fetch/return the existing order; enforce uniqueness in `InMemoryOrderRepository`. |
| Duplicate payment verification | **WARNING** | `server/src/modules/orders/order.repository.ts:183-211`; `server/src/modules/orders/order.service.ts:195-221` | `markPaymentVerifiedAtomically` prevents double-verification via atomic status/payment filter. However, under concurrent `verifyTestPayment` in MongoDB transactions, the losing transaction may hit a `WriteConflict` before returning `409` or idempotent replay, and no concurrency test exists. | Add concurrent `verifyTestPayment` test and map/retry transient `WriteConflict` errors cleanly. |
| Concurrent deductions | **PASS** | `server/src/modules/inventory/inventory.service.ts:87,232-242`; `server/src/modules/inventory/inventory.repository.ts:125-133` | Ingredients are aggregated and sorted deterministically by `ingredientId` to prevent deadlocks, and stock is decremented atomically with `$gte`. | Add concurrent multi-ingredient `deductForOrder` test. |
| Concurrent reversals | **PASS** | `server/src/modules/orders/order.service.ts:256-288`; `server/src/modules/inventory/inventory.service.ts:151-202` | Atomic `transitionOrderStatusAtomically` (`status: expectedStatus`) + deterministic `ingredientId` ordering + `order-reverse:*` keys prevent double-reversal. | Add concurrent cancellation/reversal test. |
| Failure between operations | **PASS** | `server/src/modules/orders/order.service.ts:195-221,254-289`; `server/src/modules/inventory/inventory.service.ts:92-144,160-201` | Multi-step mutations run inside `withTransaction`, rolling back partial updates on mid-operation failure. | None (note: `InMemoryBusinessStore.snapshot/restore` is global and not isolated for overlapping async transactions). |
| Transaction rollback | **WARNING** | `server/src/modules/orders/order.repository.ts:237-256`; `server/src/modules/inventory/inventory.repository.ts:188-202`; `docs/P4_DATA_MODEL_DESIGN.md:39-41` | `ClientSession.withTransaction` rollback is implemented for MongoDB replica sets, but has **never been executed against real MongoDB**. | Run integration tests against a MongoDB replica set (see Section 5B). |

---

## 5. Test Quality

### A. In-Memory Tests (`InMemoryBusinessStore`)
- `server/tests/catalog.inventory.test.ts` (`5` tests, passed) and `server/tests/orders.integrity.test.ts` (`4` tests, passed).
- **Coverage gaps:** No concurrent `createOrder` idempotency test, no concurrent `verifyTestPayment` or concurrent cancellation test, no `verifyTestPayment` mid-transaction rollback test on `INSUFFICIENT_STOCK`, and `InMemoryOrderRepository` omits unique index enforcement while `withTransaction` uses non-isolated global store snapshots.

### B. MongoDB Replica-Set Tests
- **0 tests.** `MongooseCatalogRepository`, `MongooseInventoryRepository`, `MongooseOrderRepository`, all 5 Mongoose models, partial unique indexes, `findOneAndUpdate` filters, `E11000` handling, and `ClientSession.withTransaction` rollbacks are **unverified against live MongoDB**.

### C. External Razorpay Tests
- **0 tests.** Only local HMAC signature verification with a placeholder secret is tested. Live Razorpay TEST API order creation, amount/currency verification, and payment fetch/capture are deferred to P6.

---

## Conclusion: **CONDITIONALLY ACCEPTED**

Core P4 architecture (atomic `findOneAndUpdate` stock guards, `ClientSession.withTransaction` coordination, `timingSafeEqual` HMAC check, immutable order snapshots, and append-only `StockMovement` design) is sound, **subject to resolving the following mandatory items before P5/P6 sign-off**:

1. **Enforce amount & `'INR'` currency verification** in `OrderPaymentSnapshot` and `OrderService.verifyTestPayment`.
2. **Handle MongoDB `E11000` duplicate key errors** in `OrderService.createOrder` (idempotent replay), `CatalogService` (`409 DUPLICATE_SLUG`), and `InventoryService` (`idempotencyKey`).
3. **Add unique partial indexes** on `payment.razorpayOrderId` and `payment.razorpayPaymentId` in `OrderModel`, and sync `payment.status` on `Failed`/`Cancelled` transitions.
4. **Add MongoDB replica-set integration tests** covering transactions, rollbacks, partial unique indexes, and concurrent order/payment/inventory races.
