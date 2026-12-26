# SLICECRAFT P4 — MongoDB Data Model & Integrity Design

## 1. Scope & Collections

| Collection | Model | Purpose | Key Indexes |
| :--- | :--- | :--- | :--- |
| `categories` | `CategoryModel` | Pizza catalog categories (`classic`, `veg`, `meat`) | `slug` (unique), `{ isActive: 1, displayOrder: 1 }` |
| `ingredients` | `IngredientModel` | Bases, sauces, cheese, vegetables, meat + stock & thresholds | `slug` (unique), `{ category: 1, isActive: 1 }`, `{ isActive: 1, stockQuantity: 1, lowStockThreshold: 1 }` |
| `pizzas` | `PizzaModel` | Catalog pizzas with recipe ingredient references | `slug` (unique), `categoryId`, `{ categorySlug: 1, isActive: 1, priceInr: 1 }`, `{ isFeatured: 1, isActive: 1 }` |
| `stockmovements` | `StockMovementModel` | Append-only audit trail for every stock mutation | `{ ingredientId: 1, createdAt: -1 }`, `{ orderId: 1, createdAt: -1 }`, `{ type: 1, createdAt: -1 }`, `idempotencyKey` (unique partial) |
| `orders` | `OrderModel` | Customer orders with immutable price/item snapshots & Razorpay TEST state | `orderNumber` (unique), `{ userId: 1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }`, `payment.razorpayOrderId` (sparse), `{ userId: 1, idempotencyKey: 1 }` (unique partial) |

## 2. Critical Invariants & Enforcement

1. **Server-Calculated Pricing & Strict Input Validation**:
   - `createOrderSchema` and `quoteCartSchema` use `.strict()` to reject client-supplied `totalInr`, `subtotalInr`, `unitPriceInr`, `status`, `role`, or `verifiedByBackend`.
   - `OrderService.quoteCart` and `OrderService.createOrder` resolve `PizzaModel` and `IngredientModel` prices from the database and compute `deliveryFeeInr` (`₹49` below `₹499`, `₹0` at or above `₹499`).
2. **Immutable Order Price Snapshots**:
   - `OrderItemSnapshot` and `OrderIngredientSnapshot` embed `name`, `category`, `unitPriceInr`, `quantityPerPizza`, and `lineTotalInr` at order creation time. Subsequent catalog price edits do not affect historical orders.
3. **Negative Stock Prevention & Atomic Mutations**:
   - `IngredientModel` enforces `stockQuantity >= 0` and `updateIngredientSchema` omits `stockQuantity` so stock can only change via `InventoryService`.
   - `MongooseInventoryRepository.adjustIngredientStockAtomically` uses `findOneAndUpdate` with `{ stockQuantity: { $gte: Math.abs(delta) } }` for negative deltas.
   - Multi-ingredient `deductForOrder` and `reverseForOrder` run inside `withTransaction` (MongoDB `ClientSession` transactions) sorted by `ingredientId` to prevent deadlocks and roll back partial deductions on failure.
4. **Append-Only StockMovement Audit Trail**:
   - `StockMovementModel` disables `updatedAt` and records `previousQuantity`, `delta`, `newQuantity`, `type`, `reason`, `orderId`, `actorUserId`, and `idempotencyKey`.
5. **Cart Non-Consumption**:
   - `OrderService.quoteCart` checks stock availability and calculates totals without mutating `stockQuantity` or writing `StockMovement` documents.
6. **Valid Order Status Transitions & Server-Side Payment Verification**:
   - Allowed transitions: `Pending Payment -> Received | Failed | Cancelled`, `Received -> In Kitchen | Cancelled`, `In Kitchen -> Out for Delivery | Cancelled`, `Out for Delivery -> Delivered | Cancelled`. `Delivered`, `Cancelled`, and `Failed` are terminal.
   - Transitioning `Pending Payment -> Received` is blocked from manual status updates and requires `OrderService.verifyTestPayment` (HMAC-SHA256 `timingSafeEqual` verification, `mode: 'TEST'` enforced by schema).
   - Cancelling an order with `inventoryDeducted: true` atomically reverses stock via `InventoryService.reverseForOrder`.
7. **Idempotency**:
   - Order creation is idempotent per `(userId, idempotencyKey)`.
   - Stock deductions/reversals are idempotent per `idempotencyKey` (`order-deduct:<orderId>:<ingredientId>`, `order-reverse:<orderId>:<ingredientId>`).
   - Payment verification replays with the same `razorpayOrderId` + `razorpayPaymentId` return the verified order without re-deducting stock.

## 3. Assumptions & Limitations (P4 Scope)

- **Transactions**: MongoDB multi-document transactions (`ClientSession.withTransaction`) require a replica set (e.g., MongoDB Atlas or local single-node replica set); standalone `mongod` without replica set does not support multi-document transactions.
- **No HTTP Routes or Frontend Integration in P4**: P4 delivers the data models, Zod schemas, repositories, services, and unit/in-memory tests. Express routes (`P5`) and live Razorpay TEST checkout (`P6`) are deferred to their respective phases.
- **Live MongoDB Verification**: Not run in this phase; all P4 tests run against `InMemoryBusinessStore` (in-memory repositories with transaction snapshot rollback).
