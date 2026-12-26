# SLICECRAFT P6 — Razorpay TEST Integration Report

## Objective
Implement server-side Razorpay TEST mode payment integration (order creation, payment verification, raw-body webhook handling, idempotency, and atomic order/stock consistency) while preserving P3 authentication, P4 business integrity, and P5 API behavior.

## Files Changed
- `server/src/config/env.ts` — Added `RAZORPAY_KEY_ID` (enforcing `rzp_test_*` prefix, rejecting `rzp_live_*`), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
- `server/.env.example` — Added placeholder `RAZORPAY_*` TEST environment variables.
- `server/src/app.ts` — Captured `req.rawBody` (`Buffer`) in `express.json` `verify` hook for raw-body webhook HMAC verification.
- `server/src/modules/orders/order.types.ts` — Added `CreatedRazorpayOrder`, `RazorpayOrderCreator`, `RazorpayWebhookResult`, and optional `needsReconciliation` / `finalizationError` fields on `OrderPaymentSnapshot`.
- `server/src/modules/orders/models/order.model.ts` — Added `needsReconciliation` and `finalizationError` fields to `orderPaymentSnapshotSchema`.
- `server/src/modules/orders/models/webhookEvent.model.ts` — Added `WebhookEventModel` with unique `eventId` index and 30-day TTL for webhook idempotency.
- `server/src/modules/orders/razorpay.gateway.ts` — Added `RazorpayTestGateway` (using Node `fetch` against Razorpay REST API with `rzp_test_*` Basic Auth) and `verifyRazorpayWebhookSignature`.
- `server/src/modules/orders/order.repository.ts` — Added `recordPaymentFinalizationFailure`, `claimWebhookEvent`, and `releaseWebhookEvent` to `OrderRepository` and `MongooseOrderRepository`.
- `server/src/modules/orders/order.service.ts` — Added `createRazorpayTestOrder`, `handleRazorpayWebhook`, shared `finalizeCapturedPayment`, and reconciliation marking on post-capture finalization failure.
- `server/src/modules/orders/order.validators.ts` — Added `createRazorpayOrderBodySchema` (`.strict()`) and `razorpayWebhookBodySchema`.
- `server/src/modules/orders/order.routes.ts` — Added `POST /orders/:orderId/razorpay-order`, `POST /orders/:orderId/payment/verify`, and `createRazorpayWebhookRouter`.
- `server/src/routes/v1/index.ts` — Wired `razorpayOrderCreator`, `razorpayConfig`, and `/api/v1/webhooks/razorpay`.
- `server/src/server.ts` — Wired `createRazorpayTestGateway(config)` into `V1BusinessDeps`.
- `server/tests/helpers/inMemoryBusinessRepo.ts` — Added in-memory `recordPaymentFinalizationFailure`, `claimWebhookEvent`, and `releaseWebhookEvent`.
- `server/tests/config.test.ts` — Added `rzp_test_*` acceptance and `rzp_live_*` rejection tests.
- `server/tests/razorpay.payment.test.ts` — Added focused HTTP API, mocked Razorpay gateway, and webhook tests.

## Payment Flow
1. **Order Creation (`POST /api/v1/orders`)**: Server calculates INR subtotal, delivery fee, and total from catalog DB prices; creates order in `Pending Payment` / `Pending`.
2. **Razorpay TEST Order (`POST /api/v1/orders/:orderId/razorpay-order`)**: Authenticated customer with verified email + CSRF token requests a Razorpay order. Rejects client-supplied `amount`/`currency`/`status` via `.strict()` schema. Server computes `Math.round(order.totalInr * 100)` paise in `INR`, calls Razorpay TEST API (`POST /v1/orders`), and atomically attaches `razorpayOrderId` (idempotent on repeat calls).
3. **Server-Side Payment Verification (`POST /api/v1/orders/:orderId/payment/verify`)**: Verifies HMAC-SHA256 `razorpay_signature` (`orderId|paymentId`), fetches payment from Razorpay TEST API (`GET /v1/payments/:id`), enforces `mode === 'TEST'`, `currency === 'INR'`, exact `amountPaise`, and `status === 'captured'`.
4. **Atomic Finalization & Reconciliation**: Inside `orderRepo.withTransaction`, atomically transitions `Pending Payment` -> `Received`, `payment.status` -> `Paid (Test Mode)`, and deducts ingredient stock. If finalization fails (e.g., `INSUFFICIENT_STOCK`), the transaction rolls back (`Pending Payment`, `inventoryDeducted: false`), `payment.needsReconciliation = true` and `payment.finalizationError` are recorded, and the error is returned.
5. **Webhooks (`POST /api/v1/webhooks/razorpay`)**: Verifies `X-Razorpay-Signature` against `req.rawBody` using `RAZORPAY_WEBHOOK_SECRET`, deduplicates via `claimWebhookEvent` (`X-Razorpay-Event-Id` or composite key), ignores `payment.authorized`, processes `payment.captured` / `order.paid` atomically, transitions `Pending Payment` -> `Failed` on `payment.failed`, and safely ignores out-of-order `payment.failed` events on already-paid orders.

## Tests and Exact Results
All tests below use **in-memory repositories** and **mocked Razorpay HTTP responses** (`mockedFetch`):
- Focused payment & config tests (`npx vitest run tests/razorpay.payment.test.ts tests/orders.integrity.test.ts tests/config.test.ts --reporter=dot`): **PASS** — 3 files, 20 tests passed.
- Full server test suite (`npm test -- --reporter=dot`): **PASS** — 9 files, 55 tests passed.
- TypeScript typecheck (`npm run typecheck`): **PASS** (exit code 0).
- Server build (`npm run build`): **PASS** (exit code 0).
- Diff whitespace/conflict check (`git diff --check`): **PASS** (exit code 0).

## Unresolved Limitations
- Automated tests use mocked Razorpay API responses (`mockedFetch`) and in-memory repositories rather than a live MongoDB replica set or live Razorpay TEST sandbox.
- Frontend Checkout UI (`client/`) was not modified in this backend-focused phase.

## External Sandbox Verification Status
**Not executed.** No live Razorpay TEST sandbox API calls or real Razorpay webhook deliveries were performed in this environment; all provider interactions were verified against mocked `fetch` responses and signed test payloads.

## Final Verdict
**PASS (Mocked & Unit/HTTP Integration Verified)** — Server-side Razorpay TEST integration, raw-body webhook verification, idempotency, concurrency safety, and atomic order/stock/payment consistency are implemented and verified by 55 passing tests, typecheck, and build. Live Razorpay TEST sandbox verification remains pending external credentials/network testing.
