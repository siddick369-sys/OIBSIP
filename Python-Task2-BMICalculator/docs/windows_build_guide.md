# Windows Executable Build & Distribution Guide — BMI Calculator 2.0

This guide explains how to build, package, and distribute the Windows desktop executable (`.exe`) for **BMI Calculator 2.0** using PyInstaller.

## 1. Prerequisites

- **OS:** Windows 10 / Windows 11 (64-bit)
- **Python:** Python 3.11+ with **Tcl/Tk (`tkinter`)** enabled in the installer
- **Runtime dependencies:** Installed from `requirements.txt` (`matplotlib==3.11.0`)
- **Build-only dependency:** `pyinstaller` (installed in the build virtual environment; not required for running from source)

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install pyinstaller
```

## 2. Resource & User-Data Path Architecture

When running as a frozen PyInstaller executable (`getattr(sys, "frozen", False)`), `app/app_paths.py` separates read-only bundled assets from writable user data:

- **Bundled assets (`assets/logo.png`, `assets/logo.ico`, `assets/splash.png`):** Resolved from `sys._MEIPASS` via `get_resource_path(...)`.
- **Writable user data (`bmi_calculator.db` and `config/settings.json`):** Stored under `%LOCALAPPDATA%\BMI-Calculator\` (`data/` and `config/`) so the application works even when installed in a read-only directory such as `Program Files` or launched as a single-file `.exe`.

## 3. Build Option A — Folder Distribution (`onedir`, Recommended for Faster Startup)

The repository includes `BMI-Calculator.spec`, configured for a windowed GUI build with the custom Windows icon (`assets/logo.ico`) and bundled `assets/` directory:

```powershell
.\.venv\Scripts\python.exe -m PyInstaller --noconfirm --clean BMI-Calculator.spec
```

Output:
- `dist\BMI-Calculator\BMI-Calculator.exe` (alongside its runtime libraries and `assets/`)

## 4. Build Option B — Single-File Executable (`onefile`, Portable Distribution)

To package the entire application into a single standalone `.exe`:

```powershell
.\.venv\Scripts\python.exe -m PyInstaller --noconfirm --clean `
  --onefile --windowed `
  --name BMI-Calculator `
  --icon assets\logo.ico `
  --add-data "assets;assets" `
  --hidden-import matplotlib.backends.backend_tkagg `
  --hidden-import matplotlib.backends.backend_pdf `
  --hidden-import matplotlib.backends.backend_agg `
  main.py
```

Output:
- `dist\BMI-Calculator.exe`

## 5. Verification Checklist

Before distributing either build:
1. Launch `BMI-Calculator.exe` outside the project root (e.g., from `dist\` or Desktop).
2. Confirm the splash screen (`BMI Calculator 2.0` / `Personal BMI Tracking`) appears briefly without blocking and closes cleanly when the main window opens.
3. Confirm the custom window icon, French/English switcher, Light/Dark themes, BMI calculation, Matplotlib chart, CSV/PDF export, and Backup/Restore all work.
4. Confirm `%LOCALAPPDATA%\BMI-Calculator\data\bmi_calculator.db` and `%LOCALAPPDATA%\BMI-Calculator\config\settings.json` persist across restarts.

## 6. Windows SmartScreen & Code Signing Notice

Because this academic/internship release is **not signed with a commercial Authenticode certificate**, Windows Defender SmartScreen may display *"Windows protected your PC"* on first launch on another machine.

- Users can click **More info → Run anyway** after verifying the published **SHA-256** checksum of the `.exe`.
- For public enterprise distribution, sign `BMI-Calculator.exe` with `signtool.exe` using a trusted code-signing certificate.
