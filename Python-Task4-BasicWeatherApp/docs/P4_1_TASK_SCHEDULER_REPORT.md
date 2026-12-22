# P4.1 — Windows Task Scheduler Report

- **Real Task Creation & Query:** `TaskSchedulerManager.install_tasks(11, 0)` returned `True`; `schtasks /query /TN "BasicWeatherApp_Alerts" /fo LIST` confirmed `\BasicWeatherApp_Alerts` (`Statut: Prêt`, user-level).
- **Real Task Removal:** `TaskSchedulerManager.uninstall_tasks()` returned `True`.
- **OEM Encoding Fix:** Fixed `subprocess.run(..., text=False)` in `weather_app/notifications/scheduler.py` to prevent `UnicodeDecodeError` on French Windows OEM output.
- **Verdict:** **CERTIFIED** (creation, query, and clean removal verified on Windows 11).
