# P0 — Project Baseline (`Python-Task4-BasicWeatherApp`)

**Project:** OIBSIP Python Programming — Task 4: Basic Weather App  
**Target Directory:** `C:\Users\USER\Documents\OIBSP\OIBSIP\Python-Task4-BasicWeatherApp`  
**Parent Repository:** `https://github.com/siddick369-sys/OIBSIP`  
**Baseline Date:** 2026-12-22  

---

## 1. Environment Inspection

| Component | Observed Value | Status | Notes |
| :--- | :--- | :--- | :--- |
| **OS** | Windows | Verified | PowerShell 5.1 shell environment |
| **Python** | `Python 3.11.8` | Compliant | Meets Python 3.11 requirement |
| **Tkinter / Tcl/Tk** | `Tkinter 8.6` / `Tcl 8.6` | Available | Built-in standard GUI toolkit |
| **pip** | `pip 26.3` | Available | Installed under Python 3.11 `site-packages` |
| **requests** | `2.34.2` | Available | Pre-installed; suitable for HTTP API calls |
| **unittest** | Standard Library | Available | Built-in test runner and mocking (`unittest.mock`) |

---

## 2. Parent Repository (`OIBSIP`) Inspection

- **Local Path:** `C:\Users\USER\Documents\OIBSP\OIBSIP`
- **Git Branch:** `main`
- **Git Remote (`origin`):** `https://github.com/siddick369-sys/OIBSIP.git` (fetch & push)
- **Existing Directories:**
  - `Python-Task2-BMICalculator/`
  - `Python-Task3-RandomPasswordGenerator/`
  - `docs/` (`README_PORTFOLIO_UPDATE_REPORT.md`)
- **Task 4 Directory (`Python-Task4-BasicWeatherApp`):** Did **not** exist prior to P0. Created solely for `docs/` P0 deliverables.
- **Git Status:** Parent repository currently has untracked (`??`) files in `Python-Task3-RandomPasswordGenerator/`, `docs/`, and `OIBSIP_P6_RELEASE_REPORT.md`. No existing project files were modified, and no Git write operations (commit, push, tag) were performed.

---

## 3. `.gitignore` Analysis

The root `.gitignore` at `C:\Users\USER\Documents\OIBSP\OIBSIP\.gitignore` currently contains:
```gitignore
# Internal pre-publication / cleanup / integration reports (local only)
BMI_P3_CLEANUP_REPORT.md
BMI_P3_1_FINAL_PREPUBLICATION_REPORT.md
OIBSIP_REPOSITORY_INTEGRATION_REPORT.md

# OS / Editor
.DS_Store
Thumbs.db
```

**Observation / Limitation:** Standard Python ignore rules (`__pycache__/`, `*.py[cod]`, `.venv/`, `.pytest_cache/`, user preference files if stored locally) are not present in the root `.gitignore`. To avoid modifying parent repository files outside Task 4, a dedicated `.gitignore` can be placed inside `Python-Task4-BasicWeatherApp/` during Phase P1, and user preferences can be stored in the OS user config directory (e.g., `%APPDATA%` / `os.path.expanduser("~")`) rather than inside the repository.

---

## 4. Baseline Constraints Confirmed

- Python 3.11.8 + Tkinter/ttk 8.6 + `requests` 2.34.2 + `unittest` are all ready without requiring additional third-party packages.
- No other OIBSIP projects were touched.
- No commits, pushes, tags, releases, or deployments were performed.
