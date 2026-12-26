<div align="center">

<img src="./client/public/assets/landing-local-0.jpg" alt="SLICECRAFT Artisanal Pizza Delivery" width="100%" style="max-height:360px;object-fit:cover;border-radius:12px;" />

# SLICECRAFT

**Hand-stretched dough, baked to order — a security-first, full-stack pizza delivery platform.**

![Status](https://img.shields.io/badge/Phase-P13.2%20%2B%20Resend-23865B?style=flat-square)
![Program](https://img.shields.io/badge/OIBSIP-Level%203%20Web%20Dev-D9362B?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-React%2019%20%7C%20TypeScript%20%7C%20Vite%206-1565C0?style=flat-square)
![Backend](https://img.shields.io/badge/Backend-Express%204%20%7C%20MongoDB%207-00695C?style=flat-square)
![Email](https://img.shields.io/badge/Email-Resend%20SDK-EA6A2B?style=flat-square)
![Payments](https://img.shields.io/badge/Payments-Razorpay%20TEST%20%2F%20Mock-EA6A2B?style=flat-square)
![Tests](https://img.shields.io/badge/Tests-71%20Server%20%7C%2052%20Client-23865B?style=flat-square)

</div>

---

## Table of Contents

1. [Project Context & Problem Solved](#1-project-context--problem-solved)
2. [OIBSIP Level 3 Requirements Matrix](#2-oibsip-level-3-requirements-matrix)
3. [Key Features](#3-key-features)
4. [Tech Stack](#4-tech-stack)
5. [Architecture](#5-architecture)
6. [Visual Assets](#6-visual-assets)
7. [Local Development Setup](#7-local-development-setup)
8. [Environment Variables & Render Reference](#8-environment-variables--render-reference)
9. [Resend Email Integration](#9-resend-email-integration)
10. [Razorpay TEST Mode](#10-razorpay-test-mode)
11. [Security & Data Integrity](#11-security--data-integrity)
12. [API Overview (`/api/v1`)](#12-api-overview-apiv1)
13. [Quality, Tests & Builds](#13-quality-tests--builds)
14. [Project Structure](#14-project-structure)
15. [Known Limitations](#15-known-limitations)
16. [Acknowledgements](#16-acknowledgements)

---

## 1. Project Context & Problem Solved

**SLICECRAFT** is developed for the **Oasis Infobyte Internship Program (OIBSIP) — Level 3 (Web Development & Designing)**.

It delivers an end-to-end pizza ordering workflow where customers browse artisanal pizzas, customize their own pizza across strict ingredient rules, place orders with server-verified pricing, track preparation in real time, earn loyalty points, and post moderated reviews — while administrators manage catalog, inventory, stock alerts, orders, and reviews from a dedicated, lazy-loaded portal.

Brand palette:
- **Cream:** `#FAF8F4`
- **Tomato Red:** `#D9362B`
- **Orange:** `#EA6A2B`
- **Green:** `#23865B`

---

## 2. OIBSIP Level 3 Requirements Matrix

| Area | Official Requirement | Status | Verification Level |
| :--- | :--- | :---: | :--- |
| **Customer** | Registration, Email Verification, JWT Login, Password Reset | Implemented | Local tests + Resend SDK wired (`onboarding@resend.dev` test sender) |
| **Customer** | Menu Catalog & Product Details | Implemented | Automated tests + real local browser QA |
| **Customer** | Custom Pizza Builder (`5` bases, `5` sauces, cheeses, vegetables) | Implemented | Automated tests + real local browser QA |
| **Customer** | Cart, Server Quote & Checkout (`INR ₹`) | Implemented | Automated tests + real local browser QA |
| **Customer** | Razorpay TEST Mode Payment Integration | Implemented | Mocked provider + signature/webhook tests (`rzp_test_*` only) |
| **Customer** | Real-Time Order Tracking (`Received` → `In Kitchen` → `Out for Delivery` → `Delivered`) | Implemented | Automated tests + live local polling QA (P10.1) |
| **Admin** | Separate Admin Auth & Server-Side RBAC | Implemented | Automated tests + real local browser QA |
| **Admin** | Dashboard, Order Status Management & Unpaid Guard | Implemented | Automated tests + real local browser QA |
| **Admin** | Inventory, Auto Stock Deduction, Manual Adjustments & Low-Stock Alerts | Implemented | Automated tests + MongoDB `rs0` transactions |
| **Admin** | Transactional Email Notifications (`Resend` adapter) | Implemented | Mocked SDK tests (`email.resend.test.ts`); real delivery depends on verified domain/recipient rules |
| **Extensions** | Loyalty Program Ledger (P11), Verified Customer Reviews & Moderation (P12), Bundle Optimization (P13.2) | Implemented | Automated tests + MongoDB `rs0` + real local browser QA |

---

## 3. Key Features

### Customer Experience
- **Landing & Menu (`/`, `/menu`, `/menu/:pizzaId`)**: Live category tabs, search, sorting, availability badges, verified P12 rating summaries, and keyboard-accessible skip-to-main-content navigation (`#main-content`).
- **Custom Pizza Builder (`/builder`)**: 4-step wizard (`5` bases, `5` sauces, cheeses, up to `10` vegetables) with out-of-stock enforcement and backend-authoritative quotes (`POST /api/v1/orders/quote`).
- **Cart & Checkout (`/cart`, `/checkout`)**: Persistent `localStorage` cart with indicative delivery fee aligned with backend (`₹49` under `₹499`, free at `₹499+`), idempotent order creation, and Razorpay TEST checkout flow.
- **Order Tracking (`/orders`, `/orders/:orderId`)**: Visibility-aware **12s polling** (`useOrderPolling`), automatic stop on terminal states, bounded exponential backoff, independent payment status, post-delivery **`Review this pizza`** links (catalog items only), and **`View Rewards`** links on verified paid orders.
- **Loyalty Program (`/loyalty`, `/profile`)**: Server-authoritative point balance (`1 pt` per `₹10` eligible subtotal, excluding delivery fees), reward tier eligibility, paginated append-only ledger, and non-blocking balance summary on `/profile`.
- **Verified Customer Reviews (`/menu/:pizzaId`)**: Eligible strictly for catalog pizzas in the customer's own **`Delivered`** orders; inline edits reset to `Pending` for re-moderation.

### Administrator Portal (Lazy-Loaded)
All `/admin/*` pages are code-split via `React.lazy` + `Suspense`, reducing the initial storefront JS bundle from `511.74 kB` to **`445.05 kB`** (`123.43 kB` gzip, **`-13.0%`**, `0` Vite warnings).

- **Dashboard (`/admin`)**: Real order KPIs, recent queue, low-stock alerts, and reconciliation markers.
- **Order Management (`/admin/orders`, `/admin/orders/:orderId`)**: Status filtering and guarded transitions (`VALID_ORDER_TRANSITIONS`).
- **Menu Catalog (`/admin/catalog`, `/admin/products`, `/admin/categories`, `/admin/ingredients`)**: Create, edit, and deactivate catalog entities.
- **Inventory & Movements (`/admin/inventory`, `/admin/inventory/movements`)**: Thresholds, confirmation-gated adjustments, and append-only `StockMovement` audit history.
- **Review Moderation (`/admin/reviews`)**: Filter by `Pending` / `Approved` / `Rejected` / `All`, inspect order context, and approve or reject with optional notes.
- **Operational Alerts (`/admin/settings`)**: Live low-stock and reconciliation overview.

---

## 4. Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v3, React Router v7, Lucide React, local `@fontsource` fonts |
| **Backend** | Node.js, Express 4, TypeScript, Mongoose 8, Zod, `jose` (EdDSA/Ed25519), Helmet, `express-rate-limit` |
| **Database** | MongoDB 7 (Replica Set `rs0` for multi-document ACID transactions) |
| **Email** | Official [`resend`](https://www.npmjs.com/package/resend) Node.js SDK with responsive HTML & plain-text templates |
| **Payments** | Razorpay **TEST Mode / Mock** (`rzp_test_*` enforced; `rzp_live_*` rejected) |
| **Testing** | Vitest, Supertest, React Testing Library, JSDOM |

---

## 5. Architecture

```mermaid
flowchart LR
  Client["React 19 + Vite (Client)"] -->|HttpOnly Cookies + X-CSRF-Token| API["Express 4 /api/v1 (Server)"]
  API --> Auth["EdDSA JWT + DB Session Check"]
  API --> Mongo["MongoDB 7 rs0 (Transactions)"]
  API --> Resend["Resend SDK (Transactional Email)"]
  API --> Razorpay["Razorpay TEST / Mock Gateway"]
  Mongo --> Ledger["Append-Only Stock & Loyalty Ledgers"]
```

---

## 6. Visual Assets

Existing storefront assets included in this repository:

| Storefront Hero | Pizza Builder |
| :---: | :---: |
| <img src="./client/public/assets/landing-local-0.jpg" alt="SLICECRAFT Hero Asset" width="380" /> | <img src="./client/public/assets/builder-local-0.jpg" alt="SLICECRAFT Builder Asset" width="380" /> |

> **Note:** Full UI screenshots (Menu, Checkout, Order Tracking, Loyalty, Reviews, and Admin Portal) can be captured from a live local session and added here if desired for portfolio submission; none are fabricated in this README.

---

## 7. Local Development Setup

### Prerequisites
- Node.js `v20+` (tested on `v24.11.0`)
- MongoDB 7 replica set (`rs0`) for multi-document transactions (e.g. Docker container `slicecraft-mongo` on `127.0.0.1:27017`)

### Backend
```powershell
cd Web-Level3-PizzaDelivery\server
npm install
# Copy .env.example to .env and configure MONGODB_URI and CLIENT_URL=http://localhost:5173
npm run seed:dev   # Idempotent local dev catalog fixtures (refuses NODE_ENV=production)
npm run dev        # http://localhost:5000
```

### Frontend
```powershell
cd Web-Level3-PizzaDelivery\client
npm install
npm run dev        # http://localhost:5173
```

---

## 8. Environment Variables & Render Reference

Copy `server/.env.example` to `server/.env` (gitignored — **never commit `.env` or API keys**).

| Variable | Description | Production / Render Value |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime mode | `production` |
| `PORT` | HTTP port | Assigned by Render |
| `API_PREFIX` | Versioned API prefix | `/api/v1` |
| `CLIENT_URL` | Strict CORS & email link origin | `https://<your-frontend-origin>` |
| `MONGODB_URI` | MongoDB replica set / Atlas SRV URI | Secret in Render Dashboard |
| `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` | Ed25519 PEM keys (escaped `\n`) | Secrets in Render Dashboard |
| `EMAIL_API_PROVIDER` | Email adapter (`none` \| `resend` \| `brevo`) | `resend` |
| `EMAIL_API_KEY` | Resend API key (`re_...`) | Secret in Render Dashboard |
| `EMAIL_FROM` | Authorized sender address | Verified domain sender (or `onboarding@resend.dev` for test-only) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay **TEST** keys only (`rzp_test_*`) | Optional; never use `rzp_live_*` |

> Production deployment URL is not configured in this repository; replace placeholders with your real origin when deploying.

---

## 9. Resend Email Integration

Transactional emails are implemented in `server/src/modules/auth/email.service.ts` and `email.templates.ts` using the official `resend` Node.js SDK:

- **Supported emails:** Email verification (24h expiry, single-use token) and password reset (1h expiry, single-use token).
- **Templates:** Responsive HTML (brand cream/tomato-red/orange/green) + plain-text fallback.
- **Safety:**
  - `EMAIL_API_KEY` stays strictly server-side; never logged or exposed to clients.
  - Tokens, verification URLs, and reset links are never logged.
  - Refuses `localhost` action URLs when `NODE_ENV=production`.
  - Timeout (`10s`) and explicit `{ sent: false, reason }` error handling — never fakes delivery on provider error.
  - Preserves `EMAIL_API_PROVIDER=none` for offline/unit testing.
- **Free plan note:** Resend's published free tier offers up to **3,000 emails/month**, **100 emails/day**, and **up to 3 verified domains** (quotas subject to change by Resend). Without a verified domain, `onboarding@resend.dev` is restricted to test recipients permitted by your Resend account — it cannot freely email arbitrary external customers.

---

## 10. Razorpay TEST Mode

- **Kept in TEST / Mock mode** for internship demonstration and safety.
- `env.ts` and `razorpay.gateway.ts` enforce `rzp_test_*` and reject `rzp_live_*`.
- Signature verification (`HMAC-SHA256`), amount/currency checks, and webhook idempotency are implemented and covered by automated tests.

---

## 11. Security & Data Integrity

- **EdDSA (Ed25519) JWTs** in `HttpOnly` cookies with fresh DB user/session checks on every protected request.
- **Opaque Refresh Tokens**: SHA-256 hashed at rest, single-use atomic rotation, reuse detection, and family revocation.
- **CSRF Protection**: Strict `Origin` validation + double-submit `X-CSRF-Token` header on mutations.
- **Server-Side RBAC & Validation**: `requireRole`, `requirePermission`, `requireVerifiedEmail`, and strict Zod `.strict()` schemas.
- **Idempotency & Auditability**: Unique MongoDB indexes across orders, payments, webhooks, loyalty ledger (`uniq_loyalty_idempotency_key`), and reviews (`uniq_review_user_order_pizza`). Append-only Mongoose hooks block mutations/deletions on `StockMovement` and `LoyaltyTransaction`.

---

## 12. API Overview (`/api/v1`)

| Domain | Endpoints | Access |
| :--- | :--- | :--- |
| **Health** | `GET /health` | Public |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/logout-all`, `POST /auth/refresh`, `GET /auth/me`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password` | Public / Auth |
| **Catalog** | `GET /catalog/categories`, `GET /catalog/ingredients`, `GET /catalog/pizzas` | Public |
| **Orders** | `POST /orders/quote`, `POST /orders`, `GET /orders`, `GET /orders/:orderId`, `POST /orders/:orderId/razorpay-order`, `POST /orders/:orderId/payment/verify`, `POST /webhooks/razorpay` | Customer (Auth) / Webhook |
| **Loyalty** | `GET /loyalty/summary`, `GET /loyalty/transactions`, `GET /loyalty/rewards` | Customer (Auth) |
| **Reviews** | `GET /reviews/summaries`, `GET /reviews/pizza/:pizzaId`, `GET /reviews/pizza/:pizzaId/eligibility`, `GET /reviews/my`, `POST /reviews`, `PATCH /reviews/:reviewId` | Public / Customer |
| **Admin** | `/admin/catalog/*`, `/admin/inventory/*`, `/admin/orders/*`, `/admin/loyalty/rewards/*`, `/admin/reviews/*` | Admin RBAC |

---

## 13. Quality, Tests & Builds

```powershell
# Backend
cd Web-Level3-PizzaDelivery\server
npm run typecheck
npm test -- --run
npm run build

# Frontend
cd Web-Level3-PizzaDelivery\client
npm run typecheck
npx vitest run --maxWorkers=2
npm run build
```

Detailed phase-by-phase evidence is maintained in [docs/P7_FRONTEND_IMPLEMENTATION_REPORT.md](./docs/P7_FRONTEND_IMPLEMENTATION_REPORT.md).

---

## 14. Project Structure

```text
Web-Level3-PizzaDelivery/
├── client/                  # React 19 + Vite 6 + Tailwind v3 frontend
│   └── src/
│       ├── components/      # Shared, customer, and admin UI components
│       ├── contexts/        # Auth, Cart, and Toast contexts
│       ├── hooks/           # useOrderPolling (P10)
│       ├── pages/           # Storefront, Account, and lazy-loaded Admin pages
│       ├── services/        # Typed /api/v1 clients
│       └── test/            # Vitest + React Testing Library suites
├── server/                  # Node.js + Express 4 + TypeScript backend
│   ├── src/
│   │   ├── config/          # Env validation, MongoDB, logger
│   │   ├── common/          # Errors, rate limiting, validation middleware
│   │   ├── modules/         # auth (incl. Resend), catalog, inventory, orders, loyalty, reviews, health
│   │   ├── routes/v1/       # Versioned API router
│   │   └── scripts/         # seedLocalDev.ts (guarded local-only fixtures)
│   └── tests/               # Vitest + Supertest suites
└── docs/                    # Architecture, security, and phase certification reports
```

---

## 15. Known Limitations

- **Payments:** Kept in **Razorpay TEST / mock mode**; live transactions and refunds are out of scope.
- **Email Sender:** Without a verified Resend domain, `onboarding@resend.dev` is limited to account-permitted test recipients.
- **Loyalty Redemption:** Online checkout point redemption (`redemptionSupported: false`) is intentionally deferred.
- **Custom Pizza Reviews:** Reviews apply to catalog pizzas in `Delivered` orders (`itemType === 'catalog'`).
- **Live Demo URL:** No public production deployment URL is included in this repository.

---

## 16. Acknowledgements

Developed as part of the **Oasis Infobyte Internship Program (OIBSIP) — Level 3 (Web Development & Designing)**.
