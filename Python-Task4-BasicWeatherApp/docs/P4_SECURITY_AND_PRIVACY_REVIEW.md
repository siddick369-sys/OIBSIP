# P4 — Security & Privacy Review (`Python-Task4-BasicWeatherApp`)

**Date:** 2026-12-22  

## Security & Privacy Checklist
- **No secrets / API keys:** Open-Meteo is keyless; no credentials or `.env` files exist.
- **No silent geolocation:** City selection is strictly manual by the user.
- **No untrusted shell execution:** `notifier.py` escapes single quotes for PowerShell WinRT Toast; `scheduler.py` uses fixed task names and `sys.executable`/`app.py` paths (never user input).
- **No admin privileges required:** Scheduled tasks and installation target `%LOCALAPPDATA%` (user scope).
- **Atomic local persistence:** `config.json` and `notification_state.json` under `%LOCALAPPDATA%\BasicWeatherApp\` use `tempfile.mkstemp` + `os.fsync` + `os.replace`.
- **Clean uninstallation:** `uninstall_user.ps1` and `BasicWeatherApp.iss` remove `BasicWeatherApp_Alerts` and `BasicWeatherApp_DailyBulletin` scheduled tasks.
- **Attribution:** `Weather data by Open-Meteo.com (CC-BY 4.0)` displayed in UI and README; internal alerts are clearly non-official indicative detections.
