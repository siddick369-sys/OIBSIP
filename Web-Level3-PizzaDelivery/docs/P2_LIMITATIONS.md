# Phase P2 Limitations & Pending Backend Dependencies

1. **No Backend Persistence Yet:** All customer profiles, orders, catalog mutations, stock adjustments, and `StockMovement` logs operate in local React state / `localStorage` (`DEMO` mode) and reset on reload (except cart items in `localStorage`).
2. **No Real Authentication or RBAC:** `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, and `/admin/login` perform client-side validation only. Real JWT issuance, password hashing, and `admin` role enforcement will be built in Phases P3–P5.
3. **No Real Razorpay Checkout or Signature Verification:** `/checkout` provides a `TEST MODE` UI state preview only. Order total recalculation, Razorpay order creation, and cryptographic HMAC-SHA256 verification will be implemented in Phase P6.
4. **No Real Email Delivery:** `/admin/settings` and auth confirmation screens preview notification states without sending emails.
5. **MongoDB Not Provisioned Locally:** `mongod` / `mongosh` are not installed in the local PATH; Phases P3–P4 will support both MongoDB Atlas and local MongoDB via `MONGODB_URI`.
