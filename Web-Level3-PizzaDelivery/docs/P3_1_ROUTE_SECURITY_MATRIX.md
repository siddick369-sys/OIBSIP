# P3.1 Route Security Matrix (`docs/P3_1_ROUTE_SECURITY_MATRIX.md`)

| Route | Method | Access Class | Middlewares Applied |
| :--- | :---: | :--- | :--- |
| `/health/live` | `GET` | Public | None (process liveness only) |
| `/health`, `/health/ready` | `GET` | Public | DB readiness probe (`503` if disconnected) |
| `/api/v1` | `GET` | Public | API metadata |
| `/api/v1/auth/register` | `POST` | Public | `rateLimit`, `originCheck`, `validateRequest` (strict Zod, rejects `role`) |
| `/api/v1/auth/login` | `POST` | Public | `rateLimit`, `originCheck`, `validateRequest` |
| `/api/v1/auth/refresh` | `POST` | Cookie-Authenticated | `rateLimit`, `originCheck`, `requireCsrfToken`, atomic rotation |
| `/api/v1/auth/logout` | `POST` | Public / Idempotent | `originCheck` |
| `/api/v1/auth/verify-email` | `POST` | Public (Token) | `rateLimit`, `originCheck`, `validateRequest` |
| `/api/v1/auth/resend-verification` | `POST` | Public | `rateLimit`, `originCheck`, `validateRequest` |
| `/api/v1/auth/forgot-password` | `POST` | Public | `rateLimit`, `originCheck`, `validateRequest` (neutral response) |
| `/api/v1/auth/reset-password` | `POST` | Public (Token) | `rateLimit`, `originCheck`, `validateRequest` |
| `/api/v1/auth/me` | `GET` | Authenticated | `authenticate`, `requireActiveAccount` |
| `/api/v1/auth/logout-all` | `POST` | Authenticated | `authenticate`, `requireActiveAccount`, `requireCsrfToken` |
| `/api/v1/auth/change-password` | `POST` | Authenticated | `authenticate`, `requireActiveAccount`, `requireCsrfToken`, `validateRequest` |
| `/api/v1/auth/sessions` | `GET` | Authenticated | `authenticate`, `requireActiveAccount` |
| `/api/v1/auth/sessions/:sessionId` | `DELETE` | Authenticated (Own) | `authenticate`, `requireActiveAccount`, `requireCsrfToken` |
| `/api/v1/auth/verified-check` | `GET` | Verified Email | `authenticate`, `requireActiveAccount`, `requireVerifiedEmail` |
| `/api/v1/auth/admin-check` | `GET` | Admin Only | `authenticate`, `requireActiveAccount`, `requireRole('admin')`, `requirePermission('admin:dashboard')` |
