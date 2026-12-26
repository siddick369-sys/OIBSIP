---
trigger: model_decision
description: Backend Express security rules for SLICECRAFT routes, CORS, Helmet, validation, and error handling.
---

# Backend Security Rules (`server/`)
- Use `helmet()`, strict `cors({ origin: config.CLIENT_URL, credentials: true })`, and `express.json({ limit: '1mb' })`.
- Validate all inputs with Zod (`validateRequest`) using `.strict()` schemas where privilege escalation is possible (e.g., reject client `role`).
- Never expose stack traces, `MONGODB_URI`, secrets, or tokens in HTTP responses or logs (`logger.ts` redacts sensitive keys).
- Apply `express-rate-limit` on auth, order, and payment endpoints; configure `TRUST_PROXY` explicitly for Render.
