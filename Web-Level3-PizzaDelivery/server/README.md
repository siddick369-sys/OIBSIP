# SLICECRAFT Backend (`server/`) — Phase P3.0 Foundation

Express.js + TypeScript + Mongoose backend foundation for **SLICECRAFT (OIBSIP Level 3)**.

## Architecture

- `src/config/env.ts` — Zod-validated environment configuration (`NODE_ENV`, `PORT`, `API_PREFIX`, `LOG_LEVEL`, `CLIENT_URL`, `MONGODB_URI`).
- `src/config/logger.ts` — Structured JSON logger with automatic redaction of sensitive keys.
- `src/config/database.ts` — Centralized Mongoose connection, reconnect/disconnect listeners, and clean shutdown.
- `src/common/errors/AppError.ts` — Operational error class.
- `src/common/middleware/` — `requestId`, `requestLogger`, `validateRequest` (Zod), `notFoundHandler`, `errorHandler`.
- `src/modules/health/` — `GET /health`, `GET /health/live`, `GET /health/ready` (`503` when DB disconnected).
- `src/routes/v1/` — Versioned `/api/v1` router.

## Scripts

```powershell
npm install
npm run dev        # tsx watch src/server.ts
npm run typecheck  # tsc --noEmit
npm test           # vitest run
npm run build      # tsc -p tsconfig.json -> dist/
npm start          # node dist/server.js
```

## Render Compatibility

Configured via `../render.yaml`:
- Root directory: `server`
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Health check path: `/health`
