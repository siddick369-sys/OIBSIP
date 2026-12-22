# P4 — Notification & Daily Bulletin Design (`Python-Task4-BasicWeatherApp`)

## 1. Architecture Overview
- **Rules Engine (`weather_app/notifications/rules.py`):** Pure Python, zero UI dependencies. Evaluates `WeatherReport` against centralized `NotificationThresholds` (`heat_c=35.0`, `cold_c=0.0`, `wind_kmh=50.0`, `gust_kmh=70.0`, `precip_mm_h=10.0`, WMO thunderstorm/snow/fog codes).
- **Open-Meteo Fields:** `wind_gusts_10m` and `precipitation` are added to `current=` in `OpenMeteoClient.fetch_forecast` (stored as `Optional[float]` on `CurrentWeather`, `None` if absent—never invented).
- **Priorities:** `info` (daily bulletin), `attention` (wind, extreme temp, rain, snow, fog), `important` (thunderstorm / severe gusts). Internal detections are clearly labeled as indicative, never official authority alerts.
- **Anti-Spam & Deduplication (`weather_app/notifications/state.py`):** Atomic JSON under `%LOCALAPPDATA%\BasicWeatherApp\notification_state.json`. Tracks `active_alerts` (with `cooldown_hours=6.0`, cleared when condition disappears so reappearance triggers again) and `last_daily_bulletin_date` (`YYYY-MM-DD` local Windows date).
- **Daily 11:00 Bulletin:** Uses local Windows `datetime.now()` (respects DST automatically). If current local time >= configured `daily_bulletin_hour` (default `11:00`) and `last_daily_bulletin_date != today`, sends today's bulletin (catch-up policy if PC was off at 11:00) and records `today`.
- **Windows Toast (`weather_app/notifications/notifier.py`):** Uses built-in Windows 10/11 WinRT `ToastNotificationManager` via PowerShell (zero extra pip dependencies, works from both `python app.py` and PyInstaller `.exe`).
- **Background Execution (`app.py --background-check`):** Headless mode (no Tkinter window) registered via user-level Windows Task Scheduler (`schtasks.exe`, no admin required) and cleanly removed on uninstall.
- **Consent:** Explicit user opt-in in the UI Notifications section; no silent geolocation.
