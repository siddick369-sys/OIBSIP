---
trigger: model_decision
description: Testing, build verification, and truthful reporting rules for SLICECRAFT.
---

# Testing & Verification Rules
- Run `npm run typecheck`, `npm test`, and `npm run build` in `server/`, plus `npm run typecheck` and `npm run build` in `client/` after changes.
- Always classify tests explicitly: Unit, Integration (In-Memory / Mocked DB), Concurrency, vs Live MongoDB (never claim live DB passes without a real DB).
- Never report a test as passing unless executed after the final edit.
