# Phase P3.0-A — Baseline & Initial Audit (`docs/P3_BASELINE.md`)

## 1. Repository & Git State
- **Project Root:** `C:\Users\USER\Documents\OIBSP\OIBSIP\Web-Level3-PizzaDelivery`
- **Git Branch:** `main`
- **Latest Commit:** `c4303af docs(oibsip): finalize repository documentation and weather installer certification`
- **Untracked / Local Work:** `Web-Level3-PizzaDelivery/`, the 4 original Stitch HTML files at repo root, and prior Python task reports. No commits or pushes have been made.
- **Python Tasks Status:** `Python-Task2-BMICalculator`, `Python-Task3-RandomPasswordGenerator`, `Python-Task4-BasicWeatherApp` untouched.

## 2. Observed Architecture & Toolchain
- **Node.js:** `v24.11.0`
- **npm:** `11.6.1`
- **Frontend (`client/`):** React `19.0.0`, TypeScript `~5.7.2`, Vite `^6.0.11`, Tailwind CSS `^3.4.17`, React Router `^7.1.5`, Lucide React `^1.96.0`, local `@fontsource/*` fonts. Compiles cleanly (`tsc --noEmit` & `vite build` exit `0`).
- **Backend (`server/`):** Currently contains only `.env.example` and `README.md`. No `package.json`, `tsconfig.json`, `src/`, or `tests/` exist yet.
- **Deployment Blueprints:** `render.yaml` (`rootDir: server`, `buildCommand: npm install && npm run build`, `startCommand: npm start`, `healthCheckPath: /health`, `plan: free`) and `client/vercel.json` (SPA rewrites).

## 3. Gaps Identified Between Frontend (`apiClient.ts`) & Expected Backend (`/api/v1`)
1. `API_URL` in `client/src/services/apiClient.ts` defaults to `http://localhost:5000/api` instead of `/api/v1`, and URL joining lacks slash normalization.
2. `204 No Content` responses are not handled before calling `response.json()`.
3. Caller-supplied `options.signal` (`AbortSignal`) is overwritten by the internal timeout `AbortController`.
4. `FormData` bodies receive `Content-Type: application/json`, which breaks multipart boundaries.
5. Non-JSON `2xx` or `4xx/5xx` responses (e.g., Render `502`/`503` HTML/text) are not gracefully parsed.
6. `.env.example` files reference `/api` instead of `/api/v1`.
7. `server/` lacks `API_PREFIX` and `LOG_LEVEL` in `.env.example`.

## 4. Risks Identified
- **No Local MongoDB:** `mongod` and `mongosh` are not installed in the local PATH; backend tests must explicitly distinguish mocked/unit/integration tests (without live DB) from real MongoDB connection tests.
- **Render Compatibility:** `render.yaml` expects `npm install && npm run build` and `npm start` inside `server/` with dynamic `PORT` binding and `GET /health` returning `200` (ready) or `503` (DB unavailable).

## 5. Planned Files (P3.0-B to P3.0-J)
- `server/package.json`, `server/tsconfig.json`, `server/vitest.config.ts`, `server/.env.example`, `server/README.md`
- `server/src/config/{env.ts,database.ts,logger.ts}`
- `server/src/common/errors/AppError.ts`
- `server/src/common/middleware/{requestId.ts,requestLogger.ts,errorHandler.ts,notFoundHandler.ts,validateRequest.ts}`
- `server/src/modules/health/{health.controller.ts,health.routes.ts}`
- `server/src/routes/v1/index.ts`
- `server/src/app.ts`, `server/src/server.ts`
- `server/tests/{config.test.ts,health.test.ts,security.test.ts}`
- Updates to `client/src/services/apiClient.ts`, `client/.env.example`
- Documentation: `docs/P3_{IMPLEMENTATION_REPORT,TEST_REPORT,FRONTEND_INTEGRATION,SECURITY_REVIEW,LIMITATIONS}.md`
