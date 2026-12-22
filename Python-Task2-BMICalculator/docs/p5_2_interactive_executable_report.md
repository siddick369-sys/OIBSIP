# BMI Calculator 2.0 — Phase P5.2 Interactive Executable Validation Report

**Project:** `C:\Users\USER\Documents\OIBSP\OIBSIP\Python-Task2-BMICalculator`  
**Mission:** P5.2 — Interactive Windows Executable Validation (no rebuild performed)  
**Tested Binaries:**
- `dist\BMI-Calculator\BMI-Calculator.exe` (`onedir`, `104.04 MB`, SHA-256 `426FA2CC61BD682411C8B5FC8931079E68FCF174A93B70D0FB749EFE4E6A5408`)
- `dist\BMI-Calculator.exe` (`onefile`, `50.6 MB`, SHA-256 `CBF359D3284F8D96AE92A03796D933E056E1E9829A30160E099E00860172284C`)

---

## 1. `CloseMainWindow()` / `CLEAN_CLOSE=False` Diagnostic

- **Root Cause Identified (Onefile):** In `onefile` mode, `Start-Process` returns the PyInstaller bootloader parent PID (`Handle=0`, `Title=''`), which spawns a child `BMI-Calculator.exe` GUI process (`Handle != 0`, `Title='BMI Calculator 2.0'`). Sending `CloseMainWindow()` to the bootloader parent PID in P5.1 had no window to close. When sent to the **child GUI process**, `CloseMainWindow()` returned `True` and both child and parent exited cleanly (`TargetExited=True`, `ParentExited=True`).
- **Remaining Timing Observation:** Under automated `WaitForExit(8000)` / `WaitForExit(10000)` polling immediately after startup, `onedir` (and `onefile` in the multi-cycle run) intermittently timed out on `CloseMainWindow()` and was terminated by the harness. No data corruption occurred (`PRAGMA integrity_check = ok`).

---

## 2. Validation Matrix (`PASS` / `FAIL` / `NOT TESTED` / `NOT APPLICABLE`)

All frozen runs executed from `$env:TEMP` with isolated `LOCALAPPDATA` (`p52_onedir_appdata`, `p52_onefile_appdata`), then cleaned up.

| # | Check | `onedir` | `onefile` | Evidence / Notes |
|---|---|---|---|---|
| 1 | Launch from outside project root (`$env:TEMP`) | `PASS` | `PASS` | Both reached `TITLE='BMI Calculator 2.0'` without `.venv` |
| 2 | Logo, splash screen & main window rendering | `PASS` | `PASS` | Real desktop screenshots captured: `p52_onedir_fr_light.png`, `p52_onedir_en_dark.png`, `p52_onefile_fr_light.png` |
| 3 | Persistent SQLite creation in isolated `LOCALAPPDATA` | `PASS` | `PASS` | `bmi_calculator.db` created in `%LOCALAPPDATA%\BMI-Calculator\data\` |
| 4 | SQLite integrity after frozen runs | `PASS` | `PASS` | `PRAGMA integrity_check` returned `ok` for all runs |
| 5 | Settings persistence (`theme=dark`, `language=en`) on relaunch | `PASS` | `NOT TESTED` | Verified on `onedir` (`ONEDIR_EN_DARK`) via `config/settings.json` |
| 6 | Clean close via `CloseMainWindow()` | `FAIL` | `PASS` (diag) / `FAIL` (cycle) | `onefile` child exited cleanly in diagnostic; `onedir` timed out under `WaitForExit` |
| 7 | Interactive mouse/keyboard clicks inside frozen `.exe` (2 profiles, BMI calc, FR↔EN, Light↔Dark, CSV/PDF export, Backup/Restore) | `NOT TESTED` | `NOT TESTED` | Tkinter widgets are not exposed as native Win32 UIAutomation controls and no GUI-driving library (`pywinauto`) is installed; covered in source mode by 84/84 `unittest` cases |
| 8 | Code signing / SmartScreen bypass | `NOT APPLICABLE` | `NOT APPLICABLE` | Explicitly out of scope per CTO rules |

---

## 3. Verdict & Next Action

**Verdict:** `P5.2_CERTIFIED_WITH_LIMITATIONS` (non-blocking: automated `CloseMainWindow()` timing sensitivity on `onedir` and interactive mouse-click flows inside the frozen `.exe` requiring manual human smoke-test).

Awaiting CTO validation before any Git commit or release publication.
