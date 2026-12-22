# Test Report — Basic Weather App (`Python-Task4-BasicWeatherApp`)

**Final Verification Date:** 2026-12-22  
**Command:** `python -m unittest discover -s tests -v`  
**Result:** **36 tests ran in 6.565s — OK (36 PASS, 0 FAIL, 0 SKIP)**  
**Compilation:** `python -m compileall -q weather_app tests app.py` — **EXIT 0**  
**Whitespace/Diff Check:** `git diff --check` — **EXIT 0**  

---

## Automated Offline Suite Breakdown

| Test File | Tests | Scope |
| :--- | :---: | :--- |
| `tests/test_models.py` | 6 | Coordinate bounds, NaN/Inf rejection, numeric/date validation |
| `tests/test_api_client.py` | 6 | Geocoding query params, timeout, connection error, HTTP 429, HTTP 503, invalid JSON |
| `tests/test_weather_service.py` | 7 | Single/multiple/empty geocoding, complete 5-day report, missing fields, inconsistent arrays |
| `tests/test_weather_codes.py` | 3 | Known WMO codes (EN/FR/indicator), >=28 documented codes, unknown fallback |
| `tests/test_units.py` | 3 | Celsius↔Fahrenheit, km/h↔mph, formatting |
| `tests/test_config.py` | 3 | Missing config defaults, corrupt JSON recovery, atomic persistence |
| `tests/test_ui.py` | 8 | Window defaults, loading state, disambiguation, stale response guard, independent unit toggles, theme persistence, error banner, clean close |

---

## Controlled Live API Check (P3-C)

Executed once outside the automated offline suite:
- Geocoding query `"Paris"`: returned 5 locations (`Paris — Île-de-France Region — France`).
- Forecast query for top result: returned current temperature (`7.0°C`), timezone (`Europe/Paris`), and `5` daily forecast entries.
