# Deployment & Cloud Architecture Guide — SLICECRAFT

> **Status:** Prepared for future free-tier deployment. **No deployment has been executed yet.**

## Target Free Architecture

| Layer | Platform | Plan | Responsibility |
| :--- | :--- | :--- | :--- |
| **Frontend** | Vercel | Hobby (Free) | Static React + Vite SPA (`client/`), SPA routing via `vercel.json` |
| **Backend** | Render | Free Web Service | Node.js + Express + TypeScript API (`server/`), `/health` probe |
| **Database** | MongoDB Atlas | M0 Sandbox (Free) | Persistent storage (replica set enabled by default) |
| **Email** | HTTPS Email API (Resend / Brevo) | Free Tier | Transactional emails via HTTPS `fetch` (no raw SMTP ports) |
| **Payments** | Razorpay | TEST MODE | Order creation & backend HMAC-SHA256 signature verification |

---

## 1. Environment Separation (`development` vs `production`)

- **Frontend (`client/.env.example`)**:
  - Uses `VITE_API_URL` (`http://localhost:5000/api` in development, `https://<render-service>.onrender.com/api` in production).
  - Never stores secrets in `VITE_*` variables (all `VITE_*` values are bundled into client JS).
- **Backend (`server/.env.example`)**:
  - Uses `NODE_ENV` (`development` vs `production`), `CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `EMAIL_API_KEY`.
  - Cookie flags (`secure`, `sameSite`) and error verbosity are strictly conditioned on `NODE_ENV === 'production'`.

---

## 2. Strict CORS & Express Readiness (Phases P3–P6)

- **Strict CORS**: Express must configure `cors({ origin: process.env.CLIENT_URL, credentials: true })` and reject requests from unauthorized origins (never `origin: '*'`).
- **Health Endpoint (`GET /health`)**:
  - Returns HTTP `200` when Express is up and MongoDB is connected (`{ status: 'ok', db: 'connected', uptime }`), or HTTP `503` when MongoDB is disconnected (`{ status: 'degraded', db: 'disconnected' }`).
  - Configured as `healthCheckPath: /health` in `render.yaml`.
- **Render Free Cold Starts**:
  - Render Free Web Services sleep after inactivity and may take 30–50s to wake up.
  - `client/src/services/apiClient.ts` uses a `45_000 ms` `AbortController` timeout and surfaces a clear `COLD_START_TIMEOUT` / `NETWORK_ERROR` message to the user.
  - **No artificial ping/keep-alive cron** is used to bypass Render sleep.

---

## 3. Data Persistence & Security Constraints

- **Stateless Render Filesystem**: Render Free instances use an ephemeral filesystem. Never store uploads, logs, or state on local disk; persist all application state in **MongoDB Atlas**.
- **MongoDB Reconnection & Unavailability**: Configure Mongoose with `serverSelectionTimeoutMS` and `socketTimeoutMS`, attach `disconnected`/`reconnected` listeners, and return `503 Service Unavailable` cleanly when the database is unreachable.
- **Payment Integrity**: Never treat any frontend callback or HTTP response as proof of payment; verify Razorpay signatures cryptographically (`HMAC-SHA256`) on the backend before confirming orders.

---

## 4. Future Deployment Steps (When Authorized)

1. **MongoDB Atlas**: Create M0 cluster, configure network access & database user, copy `MONGODB_URI`.
2. **Render**: Connect repo with `render.yaml` (`rootDir: server`, `buildCommand: npm install && npm run build`, `startCommand: npm start`), set secret env vars (`CLIENT_URL`, `MONGODB_URI`, `JWT_SECRET`, `RAZORPAY_*`, `EMAIL_*`).
3. **Vercel**: Import `Web-Level3-PizzaDelivery/client`, set `VITE_API_URL` and `VITE_RAZORPAY_KEY_ID`, deploy with `vercel.json` SPA rewrites.
4. **Cross-Origin Sync**: Update `CLIENT_URL` on Render to the final `https://*.vercel.app` URL.
