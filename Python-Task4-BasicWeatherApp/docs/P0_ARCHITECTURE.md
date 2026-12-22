# P0 — Technical Architecture (`Python-Task4-BasicWeatherApp`)

---

## 1. Architectural Principles

- **Proportionality:** Clean separation of concerns without over-engineering (no DI frameworks, no async event loops competing with Tkinter, no ORM).
- **Thread Safety:** Tkinter is single-threaded. All HTTP calls run in a daemon worker `threading.Thread`, and results/errors are passed back to the main UI thread via a `queue.Queue` polled with `root.after(100, ...)`.
- **Resilience:** Explicit HTTP timeouts (`10s`), `requests.Session` reuse, strict payload validation, and typed domain exceptions.

---

## 2. Proposed Directory Structure

```text
Python-Task4-BasicWeatherApp/
├── app.py                        # Application entry point
├── requirements.txt              # Runtime dependency: requests>=2.31.0
├── README.md                     # Setup, usage, features, Open-Meteo attribution
├── docs/                         # P0..Pn engineering documentation
├── weather_app/
│   ├── __init__.py
│   ├── models.py                 # Dataclasses & domain exceptions
│   ├── weather_codes.py          # WMO code -> description & icon mapping
│   ├── units.py                  # Temperature & wind unit conversion/formatting
│   ├── api_client.py             # OpenMeteoClient (HTTP GET, timeouts, error mapping)
│   ├── weather_service.py        # Orchestrates geocoding, forecast, parsing
│   ├── config.py                 # JSON user preferences (last city, unit, theme)
│   └── ui/
│       ├── __init__.py
│       ├── theme.py              # Light/Dark ttk & Tk color palettes
│       └── main_window.py        # MainWindow + background worker queue pattern
└── tests/
    ├── __init__.py
    ├── test_api_client.py        # Mocked HTTP error, timeout, JSON, HTTP status tests
    ├── test_weather_service.py   # Geocoding, multi-result, incomplete payload, forecast tests
    ├── test_weather_codes.py     # WMO code mapping & unknown fallback tests
    ├── test_units.py             # C/F & kmh/mph conversion tests
    └── test_config.py            # Preference load/save & corrupt file resilience tests
```

---

## 3. Layer Responsibilities

### 3.1 `models.py` (Data Models & Exceptions)
- **Dataclasses:**
  - `Location(id, name, latitude, longitude, country, admin1, timezone)`
  - `CurrentWeather(temperature, apparent_temperature, humidity, wind_speed, weather_code, observed_at)`
  - `DailyForecast(date_str, weather_code, temp_max, temp_min)`
  - `WeatherReport(location, current, daily_forecasts, timezone, timezone_abbreviation, utc_offset_seconds, temperature_unit, wind_speed_unit, fetched_at)`
- **Exceptions:**
  - `WeatherAppError` (base)
  - `NetworkError` (connection failure, DNS, timeout)
  - `ApiResponseError` (non-200 HTTP, invalid JSON, missing expected fields)
  - `CityNotFoundError` (empty geocoding results)

### 3.2 `api_client.py` (HTTP Client)
- Wraps `requests.Session` with configurable `timeout: float = 10.0`.
- `search_locations(query: str, count: int = 5) -> list[dict]`
- `fetch_forecast(lat: float, lon: float, temp_unit: str, wind_unit: str, forecast_days: int = 5) -> dict`
- Catches `requests.Timeout`, `requests.ConnectionError`, `requests.HTTPError`, `ValueError` (JSON decode) and raises `NetworkError` or `ApiResponseError`.

### 3.3 `weather_service.py` (Business Logic)
- Validates city input, calls `OpenMeteoClient`, maps raw dicts into `Location` and `WeatherReport` dataclasses, validates required keys (`current`, `daily`, array lengths), and raises `ApiResponseError` on incomplete payloads.

### 3.4 `ui/main_window.py` (Tkinter + Non-Blocking Concurrency)
- **Concurrency Pattern:**
  1. User clicks Search/Refresh -> UI enters loading state (`_set_loading(True)`).
  2. Launches `threading.Thread(target=..., daemon=True)`.
  3. Worker puts `("success", result)` or `("error", exc)` into `self._result_queue`.
  4. `self.root.after(100, self._poll_queue)` checks `queue.get_nowait()` on the main Tkinter thread, updates widgets, and restores `_set_loading(False)`.
- **Zero Blocking:** Main UI loop never freezes during slow networks or timeouts.
- **Disambiguation:** When geocoding returns >1 `Location`, a modal `tk.Toplevel` or inline selector lets the user pick the exact city before fetching the forecast.
