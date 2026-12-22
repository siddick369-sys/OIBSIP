# Implemented Architecture — Basic Weather App

For initial design rationale, see [P0_ARCHITECTURE.md](P0_ARCHITECTURE.md).

## Runtime Layers

1. **Presentation (`weather_app/ui/`):**
   - `theme.py`: `ThemePalette` (`LIGHT_PALETTE`, `DARK_PALETTE`) and `clam`-based `ttk.Style` configuration.
   - `main_window.py`: `MainWindow` manages all Tkinter widgets, bilingual strings (`en`/`fr`), and background worker coordination via `threading.Thread`, `queue.Queue`, and `root.after(100, ...)`. Request sequence IDs (`_request_seq`) prevent stale responses from overwriting newer searches.
2. **Application Service (`weather_app/weather_service.py`):**
   - `WeatherService` validates city queries, preserves multiple geocoding candidates, and strictly parses/validates 5-day Open-Meteo payloads into immutable dataclasses.
3. **Domain (`weather_app/models.py`, `weather_app/units.py`, `weather_app/weather_codes.py`):**
   - Zero Tkinter or HTTP dependencies; validates coordinates, finite numbers, WMO codes (28 entries + fallback), and deterministic unit conversions.
4. **Infrastructure (`weather_app/api_client.py`, `weather_app/config.py`):**
   - `OpenMeteoClient` wraps `requests.Session` with a 10s timeout and explicit exception mapping (`NetworkError`, `ApiResponseError`).
   - `ConfigManager` persists `AppConfig` atomically (`tempfile.mkstemp` + `os.replace`) under `%LOCALAPPDATA%\BasicWeatherApp\config.json`.
