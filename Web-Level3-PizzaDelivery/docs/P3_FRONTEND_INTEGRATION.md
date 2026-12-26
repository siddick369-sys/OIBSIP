# Phase P3.0 Frontend Integration Audit (`client/src/services/apiClient.ts`)

## Issues Identified & Fixed

1. **HTTP `204 No Content` & Empty Bodies:** `apiRequest` previously called `response.json()` unconditionally. Now returns `undefined as T` on `204` or empty response text.
2. **Caller `AbortSignal` Preservation:** Previously overwritten by the internal timeout `AbortController`. Now listens to caller `options.signal` and distinguishes `COLD_START_TIMEOUT` (`504`) from `REQUEST_ABORTED` (`0`).
3. **`FormData` Content-Type Handling:** Previously forced `Content-Type: application/json`. Now omits `Content-Type` when `body instanceof FormData` so the browser generates the multipart boundary.
4. **JSON & Non-JSON Responses:** Checks `content-type` (`application/json`) before parsing JSON, safely reads text on non-JSON `2xx`/`4xx`/`5xx` responses (e.g., Render `502`/`503` proxy pages).
5. **URL Construction & `/api/v1` Prefix:** Added `resolveApiUrl` and `buildRequestUrl` to strip trailing slashes and default cleanly to `http://localhost:5000/api/v1` when `VITE_API_URL` is absent.

## Regression Risk
- **Low:** No existing P1/P2 page calls `apiRequest` yet (pages remain in `DEMO` mode until P5). Frontend TypeScript and Vite production build are verified passing after the change.
