# Phase P3.0 Security Review

## Controls Implemented
- **HTTP Headers:** `helmet()` enabled; `X-Powered-By` disabled; `X-Request-Id` attached to every response.
- **Strict CORS:** Only requests with no `Origin` or `origin === config.CLIENT_URL` are permitted; all other origins are rejected with `403 CORS_FORBIDDEN`.
- **Payload Limits:** `express.json({ limit: '1mb' })` prevents oversized JSON body DoS.
- **Error Handling & Log Redaction:** Stack traces and internal error messages are suppressed in `NODE_ENV=production`. Structured logger redacts keys matching `pass|secret|token|auth|cookie|uri|mongo|key|credential`.
- **Input & Env Validation:** Zod schemas validate startup environment variables and request payloads (`validateRequest`).

## Residual Risks (To Address in P3.1+ / P4 / P6)
1. **Rate Limiting:** Not yet applied (no auth/payment routes exist in P3.0; `express-rate-limit` will be added in P3.1 on auth/order/payment routes).
2. **Authentication & RBAC:** JWT verification, `bcryptjs` password hashing, and `role === 'admin'` guards are out of P3.0 scope and scheduled for P3.1+.
3. **NoSQL Injection / Mongo Sanitization:** To be added alongside Mongoose models in P3.1+/P4.
4. **Razorpay Signature Verification:** HMAC-SHA256 verification will be implemented in P6.
