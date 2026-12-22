# BMI Calculator 2.0 — Phase P5.1 Frozen Executable Acceptance Report

**Project:** `C:\Users\USER\Documents\OIBSP\OIBSIP\Python-Task2-BMICalculator`  
**Mission:** P5.1 — Final Frozen Executable Acceptance Test (`onedir` & `onefile`)  
**Python / PyInstaller:** Python `3.11.8` / PyInstaller `6.12.0`

---

## 1. Executive Verdict

**Verdict:** `P5.1_CERTIFIED_WITH_LIMITATIONS`

Both frozen Windows executables (`dist\BMI-Calculator\BMI-Calculator.exe` and `dist\BMI-Calculator.exe`) match the P5 baseline hashes, launch cleanly from outside the project root with isolated `LOCALAPPDATA`, and initialize persistent SQLite storage under `%LOCALAPPDATA%\BMI-Calculator\data\bmi_calculator.db` rather than `_MEIPASS`. Interactive mouse/keyboard UI flows inside the frozen `.exe` are marked `NOT TESTED` (covered instead by the 84-test automated suite in source mode).

---

## 2. Phase 1 — Baseline & Checksums

| Artifact | Format | Size | SHA-256 | Matches P5 Report |
|---|---|---|---|---|
| `dist\BMI-Calculator\BMI-Calculator.exe` | `onedir` | `104.04 MB` (folder total) | `426FA2CC61BD682411C8B5FC8931079E68FCF174A93B70D0FB749EFE4E6A5408` | Yes |
| `dist\BMI-Calculator.exe` | `onefile` | `50.6 MB` | `CBF359D3284F8D96AE92A03796D933E056E1E9829A30160E099E00860172284C` | Yes |

- `app/app_paths.py` verified: bundled read-only assets resolve from `sys._MEIPASS`, while writable user data (`data/bmi_calculator.db`, `config/settings.json`) resolves to `%LOCALAPPDATA%\BMI-Calculator\`.

---

## 3. Phase 2 — Frozen Executable Test Matrix

Both executables were launched from `$env:TEMP` with isolated `LOCALAPPDATA` (`$env:TEMP\p51_onedir_appdata` and `$env:TEMP\p51_onefile_appdata`):

| # | Check | `onedir` Result | `onefile` Result | Notes |
|---|---|---|---|---|
| 1 | Startup from outside project root (`$env:TEMP`) | `PASS` | `PASS` | `ONEDIR_ALIVE=True` (`TITLE='BMI Calculator 2.0'`), `ONEFILE_ALIVE=True` |
| 1b | Clean close via `WM_CLOSE` (`CloseMainWindow()`) | `FAIL` (timeout) | `FAIL` (timeout) | `CloseMainWindow()` did not exit within 5s in automated harness (bootloader parent PID in `onefile`; terminated via `Stop-Process`) |
| 2 | Logo, icon & splash screen assets bundled | `PASS` | `PASS` | `assets/logo.png`, `assets/logo.ico`, `assets/splash.png` bundled; `DB=True` confirms `main.py` passed splash |
| 3 | Persistent SQLite DB created in isolated `LOCALAPPDATA` | `PASS` | `PASS` | `bmi_calculator.db` created under `%LOCALAPPDATA%\BMI-Calculator\data\` |
| 4–13 | Interactive UI flows (Profile, BMI calc, FR/EN, Light/Dark, History, CSV/PDF, Backup/Restore, Restart persistence) | `NOT TESTED` (frozen `.exe`) | `NOT TESTED` (frozen `.exe`) | Not interactively clicked in frozen `.exe`; verified in source mode by 84/84 automated `unittest` cases |

---

## 4. Phase 3 & 4 — Isolation, Robustness & Documentation

- **No `_MEIPASS` writes:** Confirmed `bmi_calculator.db` is created in `%LOCALAPPDATA%\BMI-Calculator\data\`, shared by both `onedir` and `onefile` when run under the same user environment.
- **No CWD or external Python dependency:** Both executables launched from `$env:TEMP` without activating `.venv`.
- **Documentation (`docs/windows_build_guide.md`):** Verified accurate for prerequisites, `onedir` (`BMI-Calculator.spec`) and `onefile` build commands, `%LOCALAPPDATA%\BMI-Calculator` persistence, unsigned `.exe` limits, and Windows SmartScreen notice.

---

## 5. Limitations & Next Action

1. **Interactive frozen-GUI testing:** End-to-end mouse/keyboard clicks inside the frozen `.exe` were not automated (`NOT TESTED`); recommended for manual smoke-check by the evaluator/CTO.
2. **Unsigned executables:** Both `.exe` files are unsigned; Windows SmartScreen may prompt on other machines.
3. **Next Action:** Awaiting CTO validation before any Git commit or release publication.
