# Antigravity Context & Token Optimization Report (`docs/ANTIGRAVITY_CONTEXT_OPTIMIZATION.md`)

## 1. Initial State
- **Global rule (`C:\Users\USER\.gemini\GEMINI.md`):** `4,526` bytes (kept intact — user's global reasoning template).
- **Project rules (`Web-Level3-PizzaDelivery/`):** None existed (`AGENTS.md`, `.agents/rules/`, and `.antigravityignore` were all absent).
- **Repository exclusions:** Only `.gitignore` existed at `OIBSIP/.gitignore` (8 lines); no `.antigravityignore` existed to exclude `node_modules/`, `dist/`, `.venv/`, `*.tsbuildinfo`, or `*.log` from agent indexing/searches.

## 2. Problems Identified
1. **Unfiltered Directory Scans:** Without `.antigravityignore`, recursive searches could touch `node_modules/`, `dist/`, `.venv/`, and build caches.
2. **Repeated Prompt Context:** Without a concise `AGENTS.md` and modular `.agents/rules/*.md`, every new conversation had to re-explain SLICECRAFT stack, security invariants, and Git rules in long prompts.
3. **Always-On vs On-Demand Context:** Loading all specialized domain rules (JWT, MongoDB, Vercel/Render, React, Testing) unconditionally on every turn would waste the `20,000`-token `defaultRulesBudget`.
4. **Plugin/MCP Overhead (Machine-Local):** Multiple unrelated plugins (chemistry, genomics, structural-biology, robotics, etc.) are installed globally in `~/.gemini/config/plugins/` and inject their skill descriptions into every turn; these are outside the project repository.

## 3. Optimizations Implemented
1. Created [OIBSIP/.antigravityignore](file:///C:/Users/USER/Documents/OIBSP/OIBSIP/.antigravityignore) (`300` bytes) excluding `node_modules/`, `dist/`, `build/`, `.vite/`, `*.tsbuildinfo`, `.venv/`, `__pycache__/`, `.git/`, `coverage/`, `.cache/`, and `*.log` — while keeping all source, tests, configs, docs, and `.env.example` files visible.
2. Created concise [Web-Level3-PizzaDelivery/AGENTS.md](file:///C:/Users/USER/Documents/OIBSP/OIBSIP/Web-Level3-PizzaDelivery/AGENTS.md) (`1,179` bytes) containing only core stack, non-negotiable security invariants, token discipline, and report format.
3. Created 7 modular conditional rules in `Web-Level3-PizzaDelivery/.agents/rules/` using `trigger: model_decision` (progressive disclosure):
   - `authentication-jwt.md` (`775` bytes)
   - `backend-security.md` (`692` bytes)
   - `frontend-react.md` (`603` bytes)
   - `mongodb.md` (`597` bytes)
   - `deployment.md` (`581` bytes)
   - `testing.md` (`524` bytes)
   - `git-policy.md` (`478` bytes)
4. Zero business code, Python projects, or Stitch HTML files were modified.

## 4. Files Created / Modified
- Created: `OIBSIP/.antigravityignore`
- Created: `Web-Level3-PizzaDelivery/AGENTS.md`
- Created: `Web-Level3-PizzaDelivery/.agents/rules/{authentication-jwt,backend-security,deployment,frontend-react,git-policy,mongodb,testing}.md`
- Created: `Web-Level3-PizzaDelivery/docs/ANTIGRAVITY_CONTEXT_OPTIMIZATION.md`

## 5. Instruction Sizes (Before vs After)
| File | Before | After | Loading Mode |
| :--- | ---: | ---: | :--- |
| `C:\Users\USER\.gemini\GEMINI.md` | `4,526` B | `4,526` B | Global (unchanged) |
| `Web-Level3-PizzaDelivery/AGENTS.md` | `0` B | `1,179` B | Directory-scoped (`always_on` inside project) |
| `Web-Level3-PizzaDelivery/.agents/rules/*.md` (7 files) | `0` B | `4,250` B total | `trigger: model_decision` (loaded on demand) |
| `OIBSIP/.antigravityignore` | `0` B | `300` B | Workspace ignore |

*Note: Real runtime quota savings cannot be claimed without multi-session telemetry before/after.*

## 6. Antigravity Features Confirmed (via `agy-customizations`)
- Hierarchical `AGENTS.md` / `GEMINI.md` discovery (`24,000`-byte per-file cap, `20,000`-token aggregate rules budget, path-based deduplication).
- `.agents/rules/*.md` with `trigger: model_decision` progressive disclosure.
- `.antigravityignore` workspace exclusion support.

## 7. Unconfirmed Features
- `glob` and `manual` frontmatter triggers were **not** documented in `agy-customizations/docs/rules.md` and were therefore **not** used.

## 8. Remaining Limits
- Globally installed unrelated plugins (`robotics-*`, `genomics`, `structural-biology`, `chemistry`, `scientific-literature`) still inject skill summaries into every conversation unless disabled in the Antigravity Plugins Manager.

## 9. Daily Recommendations for Lowest Token Usage
1. Disable unused science/robotics plugins in the **Antigravity Plugins Manager** when working on SLICECRAFT.
2. Start a fresh conversation per major phase (or use `/compact` when a thread gets long).
3. Reference exact file paths in prompts instead of asking the agent to search the repository.
4. Keep `AGENTS.md` under ~1.5 KB and never paste full historical reports into new prompts.
