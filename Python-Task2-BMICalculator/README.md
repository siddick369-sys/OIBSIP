# BMI Calculator — Advanced Edition (OIBSIP Python Task 2)

## 1. Project Overview

**BMI Calculator — Advanced Edition** is a desktop Python application built for **Oasis Infobyte (OIBSIP) — Python Programming Task 2**. It computes Body Mass Index (BMI) from weight (kg) and height (m), classifies results into standard health categories with accessible color-coded visual feedback, supports multiple named user profiles, persists measurement history in a local SQLite database, and plots each user's chronological BMI evolution with Matplotlib.

## 2. Objectives

- Deliver a responsive, user-friendly Tkinter desktop application requiring no CLI interaction during normal usage.
- Implement accurate BMI calculation (`weight_kg / height_m²`) rounded to two decimal places with strict input validation.
- Support multiple user profiles with isolated histories and charts.
- Persist user profiles and BMI records in a local SQLite database with foreign-key integrity and robust error handling.
- Visualize each user's BMI trend over time using an embedded Matplotlib line chart.

## 3. Features

- **BMI Calculation & Classification**:
  - Underweight: `BMI < 18.5`
  - Normal: `18.5 <= BMI < 25.0`
  - Overweight: `25.0 <= BMI < 30.0`
  - Obese: `BMI >= 30.0`
  - Displays BMI to two decimal places with color-coded result cards and category labels.
- **International Units (`app/units.py`)**:
  - Weight units: `kg` (default), `lb` (`1 lb = 0.45359237 kg`).
  - Height units: `m` (default), `cm` (`1 cm = 0.01 m`), `in` (`1 in = 0.0254 m`).
  - Switching units converts valid displayed input values safely (or clears invalid text) without silently reinterpreting numbers, and updates the history table display while SQLite always stores canonical `kg` and `m`.
- **Analytics Dashboard (`app/analytics_service.py`)**:
  - Displays **Current BMI**, **Average BMI**, **Min / Max BMI**, **Measurements count**, **7-Day Trend**, and **30-Day Trend** per active profile.
  - Trend windows compare the latest measurement in `(ref - N days, ref]` against the latest measurement in `(ref - 2N days, ref - N days]` (UTC), showing `"Insufficient data"` when either window has no valid measurement.
- **CSV & PDF Exports (`app/export_service.py`)**:
  - **Export CSV**: Exports only the active profile's chronological measurements in the currently selected display units (`kg`/`lb`, `m`/`cm`/`in`) using UTF-8 with BOM (`utf-8-sig`) and standard `csv` escaping (`Record ID`, `Recorded At (UTC)`, `Weight`, `Height`, `BMI`, `Category`, `Weight Unit`, `Height Unit`).
  - **Export PDF**: Generates a printable multi-page **BMI Health Report** via `matplotlib.backends.backend_pdf.PdfPages` (no extra external PDF dependency required), including profile header, covered period, statistical summary, embedded BMI trend chart, medical disclaimer, and paginated history table (`Page X of N`).
- **Light & Dark Themes (`app/theme_manager.py`)**:
  - Switch between **Light** and **Dark** themes immediately from the header **Appearance** selector without restarting.
  - Updates all Tkinter cards, KPI tiles, Treeview tables, inputs, buttons, and embedded Matplotlib charts in place.
  - Theme preference is persisted locally in `config/settings.json` (separate from SQLite user data). Missing, unreadable, or corrupted `settings.json` safely falls back to `light`. PDF exports remain print-friendly regardless of UI theme.
- **Bilingual Interface — Français / English (`app/i18n.py`)**:
  - Full French (`fr`, default on first launch) and English (`en`) localization across all UI labels, BMI categories, validation/error dialogs, Matplotlib charts, and CSV/PDF exports.
  - Live `Français | English` selector in the header switches language immediately without restarting and without losing typed measurements, active profile, current BMI result, or displayed history.
  - Language preference is persisted atomically alongside theme in `config/settings.json` (`{"theme": "...", "language": "fr"}`).
- **Brand Identity & Startup Splash Screen (`app/splash.py`, `assets/`)**:
  - Custom minimalist logo (`assets/logo.png`), Windows icon (`assets/logo.ico`), and non-blocking startup splash screen (`assets/splash.png`, **BMI Calculator 2.0 — Personal BMI Tracking**).
- **Input Validation**: Rejects empty fields, non-numeric text, negative values, zero values, non-finite values (`inf`/`nan`), and out-of-range measurements with clear warning dialogs.
- **Multi-User Profile Management**: Create named profiles (Unicode-supported, whitespace-normalized, duplicate-protected) and switch between profiles seamlessly.
- **Persistent SQLite History**: Stores profiles and measurements in `data/bmi_calculator.db` with `PRAGMA foreign_keys = ON` and parameterized SQL queries.
- **Interactive Matplotlib Trend Chart**: Plots chronological BMI values with category threshold lines (`18.5`, `25.0`, `30.0`), handling empty, single-point, same-day, and multi-point histories.

## 4. Technology Stack

- **Language**: Python 3.11+
- **GUI Framework**: Tkinter (`tkinter` / `ttk`, Python standard library)
- **Database**: SQLite (`sqlite3`, Python standard library)
- **Charting**: Matplotlib (`matplotlib`) embedded via `FigureCanvasTkAgg`
- **Testing**: `unittest` (Python standard library)

## 5. Project Structure

```text
Python-Task2-BMICalculator/
├── main.py
├── BMI-Calculator.spec
├── requirements.txt
├── README.md
├── .gitignore
├── assets/
│   ├── logo.ico
│   ├── logo.png
│   └── splash.png
├── app/
│   ├── __init__.py
│   ├── analytics_service.py
│   ├── app_paths.py
│   ├── backup_service.py
│   ├── bmi_calculator.py
│   ├── chart_service.py
│   ├── database.py
│   ├── export_service.py
│   ├── gui.py
│   ├── history_service.py
│   ├── i18n.py
│   ├── settings_store.py
│   ├── splash.py
│   ├── theme_manager.py
│   ├── units.py
│   └── user_service.py
├── tests/
│   ├── __init__.py
│   ├── test_analytics_service.py
│   ├── test_backup_service.py
│   ├── test_bmi_calculator.py
│   ├── test_database.py
│   ├── test_export_service.py
│   ├── test_history_service.py
│   ├── test_i18n.py
│   ├── test_p0_regressions.py
│   ├── test_p2a_gui.py
│   ├── test_p2b_gui.py
│   ├── test_p2c_gui.py
│   ├── test_p2c_safety_audit.py
│   ├── test_p2d_gui.py
│   ├── test_p5_gui.py
│   ├── test_p5_language_settings.py
│   ├── test_theme_manager.py
│   ├── test_units.py
│   └── test_user_service.py
├── docs/
│   ├── architecture.md
│   ├── p5_release_report.md
│   └── windows_build_guide.md
├── screenshots/
│   ├── 01_light_dashboard.png
│   ├── 02_dark_dashboard.png
│   ├── 03_imperial_units.png
│   ├── 04_insufficient_data.png
│   ├── 05_profile_switch_reset.png
│   ├── 06_csv_export_content.png
│   ├── 07_pdf_report_summary.png
│   ├── 08_pdf_pagination.png
│   ├── 09_restore_confirmation.png
│   └── 10_cross_device_restored.png
└── data/
    └── .gitkeep
```

## 6. Installation Requirements

- **Operating System**: Windows 10 / Windows 11
- **Python**: Python 3.11+ with **Tcl/Tk (`tkinter`)** enabled (included by default in the official Python Windows installer; ensure the *"tcl/tk and IDLE"* option is checked during installation).

## 7. Virtual Environment Setup (Windows 11 PowerShell)

Create an isolated virtual environment without `--system-site-packages`:

```powershell
cd <path-to-repository>\Python-Task2-BMICalculator
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

## 8. Dependency Installation

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Pinned runtime dependency: `matplotlib==3.11.0` (verified on Python 3.11.8). All other components (`tkinter`, `sqlite3`, `unittest`) are part of the Python standard library.

## 9. Application Launch

From source:

```powershell
.\.venv\Scripts\python.exe main.py
```

Or via the packaged Windows executables (built with PyInstaller; see [docs/windows_build_guide.md](docs/windows_build_guide.md)):
- **Folder build (`onedir`)**: `dist\BMI-Calculator\BMI-Calculator.exe`
- **Single-file build (`onefile`)**: `dist\BMI-Calculator.exe`

When launched as a packaged `.exe`, user data (`data/bmi_calculator.db`) and preferences (`config/settings.json`) are stored persistently under `%LOCALAPPDATA%\BMI-Calculator\`. Because the executable is unsigned, Windows Defender SmartScreen may display an *"Unknown publisher"* warning on first launch on another PC; verify the SHA-256 checksum in [docs/p5_release_report.md](docs/p5_release_report.md) and choose **More info → Run anyway** if trusted.

## 10. Test Execution

Run the full automated unit and integration test suite (uses temporary SQLite databases and never touches production data):

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

## 11. SQLite Data Storage & Privacy

- Application data is stored locally in `data/bmi_calculator.db`.
- Two tables are maintained:
  - `users` (`id`, `name`, `normalized_name`, `created_at`)
  - `bmi_records` (`id`, `user_id`, `weight_kg`, `height_m`, `bmi`, `category`, `recorded_at`)
- Foreign keys are enabled on every connection (`PRAGMA foreign_keys = ON`).
- Database files (`data/*.db`) are excluded from version control via `.gitignore` to protect user privacy.
- **Privacy Notice**: User profiles are **local display labels, not authenticated accounts**. The SQLite database is stored locally **unencrypted** (without database encryption); anyone with access to this computer or the `data/bmi_calculator.db` file can potentially read the stored profiles and measurements.

## 11B. How to Move Your BMI Calculator Data to a New Computer

You can transfer all profiles and BMI measurement histories offline to another compatible installation using **Data Management**:

1. **Create a backup on the old computer**:
   - Open BMI Calculator and click **Backup Data** in the **Data Management** section.
   - Choose a destination folder (e.g., a USB drive or private local folder) and save the portable file (`BMI_Calculator_Backup_YYYY-MM-DD_HH-MM-SS.sqlite`).
   - The backup uses SQLite's online backup API (`Connection.backup()`), preserves all profile IDs, timestamps, and canonical metric (`kg`, `m`) values, and verifies `PRAGMA integrity_check` and `PRAGMA foreign_key_check`.
2. **Transfer the backup file**:
   - Copy the `.sqlite` backup file to the new computer (USB drive, local network share, or private storage).
   - **Privacy Warning**: The backup file contains personal weight, height, and BMI records and is **not encrypted**. Store and transfer it in a private, secure location.
3. **Install BMI Calculator on the new computer**:
   - Follow Sections 6–8 above to install Python 3.11+ (with Tkinter) and `requirements.txt`, then launch `main.py`.
4. **Restore on the new computer**:
   - Click **Restore Data** in **Data Management** and select the transferred `.sqlite` file.
   - Review the detected profile count, measurement count, and timestamp, then confirm.
   - The application automatically creates a safety backup of any existing local data before atomically replacing the active database and refreshing the UI.
5. **Keep a safety copy**:
   - Retain your `.sqlite` backup in a safe private folder until you have verified your profiles and history on the new device.

### Backup Compatibility Rules
- Schema version is tracked via SQLite `PRAGMA user_version` (current version: `1`).
- Backups from compatible versions (`<= 1`) are validated and restored; backups from unknown future versions (`> 1`) or corrupted/incomplete files are rejected without modifying your active database.

## 12. Screenshots

- [Light Dashboard & Analytics](screenshots/01_light_dashboard.png)
- [Dark Theme & Matplotlib Chart](screenshots/02_dark_dashboard.png)
- [Imperial Units (`lb` / `in`) & History Conversion](screenshots/03_imperial_units.png)
- [Insufficient Data Trend Handling](screenshots/04_insufficient_data.png)
- [Profile Switch State Reset](screenshots/05_profile_switch_reset.png)
- [UTF-8 BOM CSV Export Content](screenshots/06_csv_export_content.png)
- [PDF Report Summary & Chart](screenshots/07_pdf_report_summary.png)
- [Multi-Page PDF Pagination](screenshots/08_pdf_pagination.png)
- [Database Restore Confirmation](screenshots/09_restore_confirmation.png)
- [Cross-Device Restore Verification](screenshots/10_cross_device_restored.png)

## 13. Limitations

- Designed as a single-user-at-a-time local desktop application; concurrent multi-process writes to the same SQLite file are not intended.
- Profile management is name-based without authentication/passwords, matching the official task scope.

## 14. BMI Informational & Medical Disclaimer

> **Medical Disclaimer**: Body Mass Index (BMI) and the standard adult thresholds (`< 18.5`, `18.5–24.9`, `25.0–29.9`, `≥ 30.0`) are general screening indicators and **cannot diagnose any health condition**. They are **not intended** to interpret BMI for **children or adolescents**, may not accurately reflect body composition for **muscular athletes**, and **pregnancy** requires different clinical interpretation. Results displayed by this application do not replace advice, evaluation, or treatment from a qualified healthcare professional.
