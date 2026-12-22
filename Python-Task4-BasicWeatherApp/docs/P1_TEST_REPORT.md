# P1 — Test Report (`Python-Task4-BasicWeatherApp`)

**Command:** `python -m unittest discover -s tests -v`  
**Environment:** Python 3.11.8 (Windows), 100% offline (`unittest.mock`)  
**Result:** **28 tests ran in 0.090s — OK (28 PASS, 0 FAIL, 0 SKIP)**  

---

## Test Breakdown

- `tests/test_models.py` (6 tests): valid location, invalid latitude/longitude, NaN/Inf coordinates, invalid numeric fields in `CurrentWeather` and `DailyForecast`.
- `tests/test_api_client.py` (6 tests): valid geocoding query & timeout/params verification, invalid JSON, HTTP 429, HTTP 503, `requests.Timeout`, `requests.ConnectionError`.
- `tests/test_weather_service.py` (7 tests): single valid city, unknown city (`CityNotFoundError`), multiple geocoding results preserved, complete 5-day `WeatherReport`, incomplete `current`, inconsistent `daily` array lengths, fewer than 5 daily entries.
- `tests/test_weather_codes.py` (3 tests): known WMO codes (EN/FR/indicator), >=28 documented codes, unknown code fallback.
- `tests/test_units.py` (3 tests): Celsius↔Fahrenheit, km/h↔mph, formatting.
- `tests/test_config.py` (3 tests): missing config defaults, corrupted JSON recovery, atomic save/reload persistence via `tempfile.TemporaryDirectory`.

All 20 mandatory P1-I test scenarios are covered and passing.
