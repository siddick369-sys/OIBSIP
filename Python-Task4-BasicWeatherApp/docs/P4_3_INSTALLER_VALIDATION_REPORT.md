# P4.3 — Installer Validation Report

**Installer Tested:** `dist/BasicWeatherApp-Setup-2.0.0.exe` (`SHA-256: E95E1E2766EE60EA73FA5496426CE54C8B7C0709032DB23B3B7B2E20B3823C3D`)

| Check | Result | Evidence |
| :--- | :--- | :--- |
| Silent Install (`/VERYSILENT`) | **PASS** | `SETUP_EXIT=0` |
| Installed Executable (`%LOCALAPPDATA%\Programs\BasicWeatherApp\BasicWeatherApp.exe`) | **PASS** | `EXE_EXISTS=True` |
| Start Menu Shortcut (`Basic Weather App.lnk`) | **PASS** | `LNK_EXISTS=True` |
| Installed `.exe --background-check` (no Python dependency) | **PASS** | `BG_EXIT=0` |
| Silent Uninstall (`unins000.exe /VERYSILENT`) | **PASS** | `UNINST_EXIT=0`, `REMOVED=True` |
| User Data Preservation (`%LOCALAPPDATA%\BasicWeatherApp\`) | **PASS** | Not deleted by uninstaller |
