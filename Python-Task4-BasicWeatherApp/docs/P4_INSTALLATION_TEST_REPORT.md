# P4 — Installation & Executable Test Report (`Python-Task4-BasicWeatherApp`)

## PyInstaller Executable (`dist/BasicWeatherApp/BasicWeatherApp.exe`)
- **Build Tool:** PyInstaller 6.22.3 in isolated `.venv-build` (Python 3.11.8).
- **Spec File:** `basic_weather_app.spec` (`console=False`, GUI mode).
- **SHA-256 (`BasicWeatherApp.exe`):** `33C9BCA4D2A2AE5D0A70F125620AE0B2F184BF1D697940C150208501EF202AC2`
- **Headless Smoke Test:** `.\dist\BasicWeatherApp\BasicWeatherApp.exe --background-check` exited with code `0`.

## Windows Installer
- **Inno Setup (`installer/BasicWeatherApp.iss`):** Provided and reproducible; **NOT COMPILED** on this machine because `iscc.exe` is not installed.
- **Native User-Level PowerShell Installer (`installer/install_user.ps1` / `uninstall_user.ps1`):** Provided for zero-admin installation to `%LOCALAPPDATA%\Programs\BasicWeatherApp` and clean uninstallation (including scheduled task removal).
