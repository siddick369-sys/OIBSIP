# P4 — Baseline Report (`Python-Task4-BasicWeatherApp`)

**Date:** 2026-12-22  
**Branch:** `main` (`c8ff0bd docs(oibsip): improve repository portfolio README`)  
**Python / Toolchain:** Python 3.11.8, pip 26.3, Tkinter/Tcl 8.6, `requests` 2.34.2, `unittest`  
**Build Tools:** `PyInstaller` not installed globally (will use isolated `.venv-build` in Phase 6); `iscc` (Inno Setup) not found on PATH.  

## Non-Regression Check (Phase 1.1)
- `python -m unittest discover -s tests -v`: **36/36 PASS** (`7.324s`)
- `python -m compileall -q weather_app tests app.py`: **EXIT 0**
- `git diff --check`: **EXIT 0**

## Reference SHA-256 Hashes
| File | SHA-256 |
| :--- | :--- |
| `README.md` | `A037D23EE3FB5CAB3FAD69444DAF5DBBCE385DDC05F34278A989DA2296D5CBA8` |
| `docs/ARCHITECTURE.md` | `4D811046522DF4C3D5F299439080FF2355309F3AD34BCE06D06276B65D20BCC9` |
| `docs/FINAL_SECURITY_REVIEW.md` | `49DE0A8CBEA92D36006CABBC8DB945BCC70E8B041414AFFE4B218D05E6FF5EF0` |
| `docs/P3_FINAL_AUDIT_REPORT.md` | `9A6921B4CE1490765BAB90FF44FAB5F1A83EEB146FC3C4053AA59B862D5010A6` |
| `docs/P3_FINAL_TEST_REPORT.md` | `98CF9462EAFEB45E871F1C4AE1320D53813548B02DDAA53E34AF880B98F64589` |
| `docs/FINAL_PROJECT_COMPLETION_REPORT.md` | `E684CFFB86A5D3A6ECC8AD799F5946CC8F5FE41313AD347D38F83976152449AD` |
