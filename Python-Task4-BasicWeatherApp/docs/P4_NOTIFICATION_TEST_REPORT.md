# P4 — Notification Test Report (`Python-Task4-BasicWeatherApp`)

**Command:** `python -m unittest discover -s tests -v`  
**Result:** **50 tests ran in 6.646s — OK (50 PASS, 0 FAIL, 0 SKIP)**  

## Notification Suite (`tests/test_notifications.py` — 14 tests)
- Normal weather (no alerts), high heat (`>=35°C`), extreme cold (`<=0°C`), strong wind (`>=50 km/h`), strong gusts (`>=70 km/h`), heavy rain (`>=10 mm/h`), WMO thunderstorm/snow/fog codes.
- Missing optional fields (`wind_gusts=None`, `precipitation=None`) never invented.
- Daily bulletin formatting (FR/EN) & unavailable fallback message.
- Deduplication cooldown, condition disappearance reset & reappearance, city change reset.
- Daily 11:00 local schedule & no-duplicate guard.
- Headless `run_background_check` when disabled & when API fails (`NetworkError` -> unavailable bulletin).
- `TaskSchedulerManager.install_tasks` & `uninstall_tasks` command verification (mocked `schtasks.exe`).
