---
trigger: model_decision
description: React, Vite, Tailwind v3, and API client rules for SLICECRAFT frontend.
---

# Frontend React Rules (`client/`)
- Preserve the SLICECRAFT Stitch design system (`tailwind.config.js`, `Gelasio`, `Lato`, `Source Code Pro`, `lucide-react`, INR `₹`).
- Use `apiRequest` (`src/services/apiClient.ts`) with `VITE_API_URL`, `credentials: 'include'`, `X-CSRF-Token`, and single-flight refresh.
- Never store auth/refresh tokens in `localStorage` or `sessionStorage`, and never embed secrets in `VITE_*` variables.
- Clearly label any non-connected data as `DEMO` mode.
