---
trigger: model_decision
description: Vercel Hobby, Render Free, and MongoDB Atlas deployment architecture rules for SLICECRAFT.
---

# Deployment Architecture Rules
- Frontend (`client/`): Vercel Hobby (`client/vercel.json` SPA rewrites, `VITE_API_URL`).
- Backend (`server/`): Render Free (`render.yaml`, `rootDir: server`, `healthCheckPath: /health`, dynamic `PORT`).
- Render filesystem is ephemeral: never persist user data or uploads to local disk.
- Use HTTPS email APIs (not raw SMTP) and tolerate Render cold starts (`45s` timeout) without artificial keep-alive pings.
