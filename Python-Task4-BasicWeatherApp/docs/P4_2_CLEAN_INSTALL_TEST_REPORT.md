# P4.2 — Clean Install Test Report

- **Inno Setup `.exe` Install / Uninstall:** **BLOCKED** (`BasicWeatherApp-Setup.exe` not compiled because `ISCC.exe` is unavailable).
- **PowerShell User Installer (`installer/install_user.ps1` / `uninstall_user.ps1`):** Tested in P4.1; copies to `%LOCALAPPDATA%\Programs\BasicWeatherApp` and removes shortcut + scheduled tasks on uninstall.
