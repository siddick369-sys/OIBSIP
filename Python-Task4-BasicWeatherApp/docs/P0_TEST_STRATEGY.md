# P0 — Test Strategy (`Python-Task4-BasicWeatherApp`)

---

## 1. Testing Principles

- **Framework:** Python standard library `unittest` + `unittest.mock`.
- **Offline Determinism:** 100% of unit and integration tests MUST use mocked HTTP responses (`unittest.mock.Mock` / `patch` on `requests.Session.get`) and MUST NOT require Internet access.
- **Execution Command:**
  ```powershell
  python -m unittest discover -s tests -v
  ```

---

## 2. Required Test Coverage Matrix

| # | Scenario | Target Module(s) | Mocked Input / Condition | Expected Outcome |
| :--- | :--- | :--- | :--- | :--- |
| **T1** | **Valid city search** | `api_client`, `weather_service` | Geocoding JSON with 1 valid result | Returns `[Location(...)]` with exact coordinates & metadata |
| **T2** | **Unknown city** | `weather_service` | Geocoding JSON `{}` (no `results` key) or `{"results": []}` | Raises `CityNotFoundError` (or returns empty list handled cleanly) |
| **T3** | **Multiple geocoding results** | `weather_service` | Geocoding JSON with 3+ cities (e.g., Paris FR, Paris US) | Preserves all candidates with `name`, `admin1`, `country` for UI disambiguation |
| **T4** | **Valid weather response** | `weather_service` | Full Forecast JSON (`current` + 5-day `daily`) | Returns populated `WeatherReport` with 5 `DailyForecast` items |
| **T5** | **Incomplete API response** | `weather_service` | Forecast JSON missing `current` or `daily` keys, or mismatched array lengths | Raises `ApiResponseError` with clear message |
| **T6** | **Invalid JSON** | `api_client` | `Response.json()` raises `ValueError` / `JSONDecodeError` | Raises `ApiResponseError` |
| **T7** | **HTTP error (4xx / 5xx)** | `api_client` | `Response.status_code = 503` or `429`, `raise_for_status()` raises `HTTPError` | Raises `ApiResponseError` |
| **T8** | **Network timeout** | `api_client` | `session.get()` raises `requests.Timeout` | Raises `NetworkError` mentioning timeout |
| **T9** | **Weather code mapping** | `weather_codes` | Known WMO codes (`0`, `3`, `61`, `95`, `99`) + unknown code (`999`) | Known codes return exact descriptions; unknown returns safe fallback |
| **T10** | **Unit conversion** | `units` | `0°C <-> 32°F`, `100°C <-> 212°F`, `km/h <-> mph` | Exact conversions within floating-point tolerance |
| **T11** | **Dates & timezones** | `weather_service`, `units` | ISO date strings (`2026-06-06`) & `timezone` / `utc_offset_seconds` | Formats day names & timezone display accurately without crashing on edge cases |

---

## 3. Additional Recommended Tests

- **Config persistence (`test_config.py`):** Save/load JSON preferences using `tempfile.TemporaryDirectory`, and verify graceful fallback to defaults if the config file is corrupted or missing.
- **Empty/short query validation:** Verify empty string or 1-char query is rejected before making any HTTP call.
