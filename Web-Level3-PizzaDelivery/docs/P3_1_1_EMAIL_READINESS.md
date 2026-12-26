# P3.1.1 Email Readiness Report (`docs/P3_1_1_EMAIL_READINESS.md`)

## 1. Verified Behavior (`server/src/modules/auth/email.service.ts`)
- **No Fake Delivery:** When `EMAIL_API_PROVIDER=none` or `EMAIL_API_KEY` / `EMAIL_FROM` is missing, `createEmailService` logs a warning with `eventType` and `provider` only, and returns `{ sent: false, reason: 'EMAIL_PROVIDER_NOT_CONFIGURED' }`.
- **Zero Token / Link Leakage:** Verification URLs and password-reset tokens are **never** written to logs.
- **Link Construction:** Uses `${config.CLIENT_URL}/verify-email?token=...` and `${config.CLIENT_URL}/reset-password?token=...` with `encodeURIComponent`.
- **HTTPS API Ready:** Configured for `https://api.resend.com/emails` via `fetch` (no raw SMTP ports).

## 2. Production Configuration Required (Future)
Set in Render environment variables (no secrets in Git):
- `EMAIL_API_PROVIDER=resend`
- `EMAIL_API_KEY=<resend_api_key>`
- `EMAIL_FROM=SLICECRAFT <no-reply@yourdomain.example>`
