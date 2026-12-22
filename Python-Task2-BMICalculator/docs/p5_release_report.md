# BMI Calculator 2.0 — Phase P5 Release Report

**Project:** `C:\Users\USER\Documents\OIBSP\OIBSIP\Python-Task2-BMICalculator`  
**Mission:** P5 — Bilingual Experience (FR/EN), Brand Identity, Splash Screen & Windows Executable  
**Python / Environment:** Python 3.11.8 (`.venv`), `matplotlib==3.11.0`, `pyinstaller==6.12.0` (build-time only)

---

## 1. Executive Verdict

**Verdict:** `P5_CERTIFIED_WITH_LIMITATIONS`

All functional, bilingual, visual identity, persistence, automated testing, and Windows `.exe` (`onedir` and `onefile`) build and execution checks passed. Two standard Windows desktop limitations are explicitly documented in Section 7.

---

## 2. Phase 0 Baseline & Preservation

- Pre-P5 regression baseline: **75/75 tests passing** (`.\.venv\Scripts\python.exe -m unittest discover -s tests -v`).
- No SQLite schema changes (`PRAGMA user_version = 1` preserved).
- No changes to BMI formula (`weight_kg / height_m**2`) or adult classification thresholds (`18.5`, `25.0`, `30.0`).
- No personal database data modified or exposed; no Git commits, pushes, or deployments performed.

---

## 3. Implemented Deliverables

### A. Bilingual Experience (`app/i18n.py`, `app/settings_store.py`)
- Supported languages: `fr` (Français, default on fresh install) and `en` (English).
- Complete translation coverage across main window, profile controls, measurement form, BMI categories, validation/error dialogs, analytics KPIs, Matplotlib chart labels/legend/title, CSV/PDF exports, backup/restore dialogs, and medical/privacy disclaimers.
- Live `Français | English` selector in the header switches language immediately without restarting and preserves typed weight/height inputs, active profile, current BMI result, and displayed history.
- Atomic persistence in `config/settings.json` via temp file + `os.replace()` (`app/settings_store.py`), shared safely with `app/theme_manager.py` without overwriting either key.

### B. Brand Identity, Assets & Splash Screen (`assets/`, `app/splash.py`, `app/app_paths.py`)
- Original minimalist assets created:
  - `assets/logo.png`
  - `assets/logo.ico`
  - `assets/splash.png`
- Non-blocking `SplashScreen(tk.Toplevel)` in `app/splash.py` displays the logo, **BMI Calculator 2.0**, **Personal BMI Tracking**, and localized loading indicator, closing cleanly via `after()` when the main window is ready (no double `tk.Tk` root).
- Window icon applied via `iconbitmap` / `iconphoto` in `app/gui.py`.
- `app/app_paths.py` resolves bundled read-only assets from `sys._MEIPASS` when frozen and stores writable user data (`data/bmi_calculator.db`, `config/settings.json`) under `%LOCALAPPDATA%\BMI-Calculator\`.

### C. Windows Executables (`BMI-Calculator.spec`, `dist/`)
- `BMI-Calculator.spec` configured with `--windowed`, `assets/logo.ico`, `assets/` data bundle, Matplotlib backend hidden imports, NumPy 2.4 submodule collection (`collect_submodules("numpy", ...)`), and excludes for unrelated global packages (`torch`, `scipy`, `pandas`, `PyQt5`, etc.).
- Built both `onedir` (`dist/BMI-Calculator/BMI-Calculator.exe`) and `onefile` (`dist/BMI-Calculator.exe`).
- `.gitignore` updated to exclude `build/` and `dist/`.

---

## 4. Automated Test Results

- Bytecode compilation: `.\.venv\Scripts\python.exe -m compileall -q app tests main.py` → **Exit code 0**.
- Full test suite: `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` → **Ran 84 tests in 15.978s — OK** (75 existing tests + 9 new P5 tests in `tests/test_i18n.py`, `tests/test_p5_language_settings.py`, `tests/test_p5_gui.py`).
- Compatibility note: `setUp()` in `tests/test_p0_regressions.py`, `tests/test_p2a_gui.py`, and `tests/test_p2d_gui.py` was updated to initialize an isolated `TranslationManager` with `"en"` so their legacy English-string assertions remain intact under the new `"fr"` default.

---

## 5. Windows Executable Verification & Checksums

Both executables were launched from outside the project root (`$env:TEMP`) with an isolated `LOCALAPPDATA` directory to verify real startup, asset loading, and persistent SQLite initialization:

| Artifact | Mode | Size | SHA-256 | Launch & DB Verification |
|---|---|---|---|---|
| `dist/BMI-Calculator/BMI-Calculator.exe` | `onedir` | 104.04 MB (folder total) | `426FA2CC61BD682411C8B5FC8931079E68FCF174A93B70D0FB749EFE4E6A5408` | `ONEDIR_ALIVE=True`, `TITLE='BMI Calculator 2.0'`, `DB_CREATED=True` (`%LOCALAPPDATA%\BMI-Calculator\data\bmi_calculator.db`) |
| `dist/BMI-Calculator.exe` | `onefile` | 50.6 MB | `CBF359D3284F8D96AE92A03796D933E056E1E9829A30160E099E00860172284C` | `ONEFILE_ALIVE=True`, `DB_CREATED=True` (`%LOCALAPPDATA%\BMI-Calculator\data\bmi_calculator.db`) |

---

## 6. Documentation Updated

- [README.md](../README.md) — updated with bilingual UI, brand/splash assets, updated file tree, and Windows `.exe` launch/SmartScreen guidance.
- [docs/windows_build_guide.md](windows_build_guide.md) — step-by-step PyInstaller build, packaging, verification, and SmartScreen guide.
- [docs/p5_release_report.md](p5_release_report.md) — this release report.

---

## 7. Known Limitations

1. **OS Native File Dialog Language:** Native Windows `tkinter.filedialog` open/save dialogs use the host Windows OS display language rather than the application's `fr`/`en` toggle.
2. **Unsigned Windows Executable (SmartScreen):** Neither `.exe` is signed with a commercial Authenticode code-signing certificate; Windows Defender SmartScreen may display an *"Unknown publisher"* prompt on other machines until signed. Users can verify the SHA-256 checksums above before running.

---

## 8. Next Action

Phase P5 is complete and ready for **CTO review and approval** before any Git commit or release tagging.
