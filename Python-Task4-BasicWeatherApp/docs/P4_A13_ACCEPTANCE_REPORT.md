# P4 — A13 Persistence & Restart Acceptance Report

**Date:** 2026-12-22  
**Test:** Real two-session `MainWindow` restart using `ConfigManager` in `tempfile.TemporaryDirectory()`.  

## Observed Results
1. Session 1: Set `last_city = Paris`, toggled `fahrenheit`, `mph`, `dark` theme, closed cleanly via `_on_close()`.
2. Session 2: Launched `MainWindow(..., auto_restore=True)`.
   - `A13_RESTORED: Paris fahrenheit mph dark` — **PASS** (city and all 3 preferences restored).
   - `A13_LIVE_REPORT: False None` — In the headless `r2.withdraw()` loop, the live background fetch did not complete within the 10s loop.

**Verdict:** Preferences & last city persistence **PASS**; live auto-fetch on withdrawn headless window **NOT CONFIRMED** in automated script.
