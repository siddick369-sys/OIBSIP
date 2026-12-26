
# SLICECRAFT — AGENT RULES

## 1. PROJECT
- Frontend: React 19, TypeScript, Vite 6, Tailwind v3, React Router v7.
- Backend: Node.js, Express 4, TypeScript, Mongoose, Zod, Vitest, Supertest.
- API prefix: `/api/v1`.
- Currency: INR (₹).
- Payments: Razorpay TEST ONLY. Never use LIVE mode.

Protected:
- Never modify `Python-Task*/`.
- Never modify the 4 root Stitch HTML files.
- Never alter unrelated project files.

## 2. SECURITY — NEVER WEAKEN
- Protected API routes: EdDSA/Ed25519 JWT verification + fresh DB User and Session checks on EVERY request. No auth cache.
- Refresh tokens: opaque, SHA-256 hash at rest, single-use atomic rotation, reuse detection and family revocation.
- Cookies: HttpOnly. Never store authentication tokens in localStorage.
- CSRF: Origin validation + X-CSRF-Token on state-changing requests.
- RBAC: server-side only. Never trust client roles or permissions.
- Validate all untrusted input server-side.
- Never expose secrets, tokens, passwords or sensitive data in logs.

## 3. TOKEN MINIMIZATION — PRIORITY
Minimize context, tool calls, output and repeated work.

### Context
- Read only files strictly required for the task.
- Start with exact target files, not repository-wide exploration.
- Follow dependencies only when necessary.
- Reuse existing code, decisions and documentation.
- Never reread unchanged files.
- Never inspect `node_modules/`, `dist/`, `build/`, `.git/`, caches or old logs.
- Never rediscover established architecture without a concrete reason.

### Execution
- Audit briefly, then execute.
- Do not produce lengthy plans before straightforward tasks.
- Do not ask for confirmation when requirements are already explicit.
- Avoid unnecessary alternatives, refactoring and abstractions.
- Modify the minimum number of files.
- Do not regenerate existing documentation.
- Do not repeat successful commands without code changes or a justified need.
- Prefer targeted tests; run full suites when scope or risk requires them.
- Do not install dependencies unless necessary.

### Tools and terminal
- Use the fewest tool calls that can reliably complete the task.
- Combine independent read-only checks when practical.
- Never dump full command output.
- Capture only exit codes, test totals and relevant errors.
- Use quiet/summary flags when supported.
- Do not hide warnings or failures.
- Never claim a check passed without executing it.

### Output
- Default to concise technical responses.
- No repeated context, tutorials or unnecessary explanations.
- Report facts, not speculation.
- Report only meaningful changes and findings.
- Keep final reports short; expand only for security issues or blockers.

## 4. ENGINEERING QUALITY
Token savings must NEVER reduce:
- Security.
- Test coverage appropriate to the change.
- Data integrity and transaction safety.
- Error handling.
- Maintainability.
- Required documentation.

Never skip a critical test to save tokens.
Never hide a failing test.
Never claim unverified behavior works.

## 5. GIT AND INFRASTRUCTURE — STRICT
No operation without explicit user authorization:
- Git commit, push, merge or reset.
- Deployment or release.
- VPS, SSH or Cloudflare changes.
- Production database or infrastructure modifications.
- Razorpay LIVE configuration.

Never create, expose or commit real secrets.
Use placeholders in examples.

## 6. VALIDATION
Run checks appropriate to the changes:
- TypeScript: `typecheck`.
- Tests: targeted first; full suite when justified.
- Build: when frontend/backend build is affected.
- Git: `git diff --check`.

Report exact results and distinguish:
- Unit tests.
- Integration tests.
- Live external-service verification.

Never describe mocked or in-memory tests as real integration tests.

## 7. REPORT FORMAT
Use this compact structure:

Objective:
Files: changed files only.
Changes:
Checks: command + PASS/FAIL + totals.
Risks: unresolved issues only.
Next: one concrete next action.

Omit empty sections.
No repeated explanations.

## 8. CONTEXT CHECKPOINT
At each completed phase:
- Update the relevant existing report.
- Record current state, decisions, test results and blockers.
- Identify the exact next task.
- Avoid copying entire source files into reports.
- Recommend `/compact` when context becomes large.
- Start a fresh conversation for an unrelated phase.

## 9. TASK EXECUTION
Follow this order:
1. Understand the exact task.
2. Read minimum necessary context.
3. Check relevant existing implementation.
4. Make minimal changes.
5. Run necessary verification.
6. Report concise evidence and remaining risks.

Do not expand scope without justification.
Do not modify unrelated modules.
Do not repeat completed work.
