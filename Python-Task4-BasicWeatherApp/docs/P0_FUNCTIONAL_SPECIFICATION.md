# P0 — Functional Specification (`Python-Task4-BasicWeatherApp`)

---

## 1. Scope & Objectives

Deliver a reliable, responsive, keyless desktop weather application built with Python 3.11 and Tkinter/ttk, powered by the Open-Meteo Geocoding and Forecast APIs.

---

## 2. Mandatory Features

| ID | Feature | Functional Behavior |
| :--- | :--- | :--- |
| **F1** | **City Search** | Text input field + Search button + `<Return>` key binding. Trims whitespace and rejects empty or <2-character queries with a clear inline message. |
| **F2** | **Geocoding & Coordinates** | Queries Open-Meteo Geocoding API (`count=5`). If 1 result: selects automatically. If multiple results: displays a clean disambiguation selector (City, Admin1, Country) so the user picks the exact location. If 0 results: shows a friendly "City not found" message. |
| **F3** | **Current Weather Display** | Displays resolved city/country, current temperature (`temperature_2m`), and weather condition. |
| **F4** | **Apparent Temperature** | Displays "Feels like" (`apparent_temperature`) in the active unit. |
| **F5** | **Humidity** | Displays relative humidity (`relative_humidity_2m`) in `%`. |
| **F6** | **Wind Speed** | Displays wind speed (`wind_speed_10m`) in `km/h` (or `mph` when Fahrenheit mode is selected, or configurable). |
| **F7** | **Weather Conditions** | Maps WMO `weather_code` to human-readable descriptions and clean Unicode/text weather indicators. |
| **F8** | **5-Day Forecast** | Displays 5 daily cards/rows (`forecast_days=5`) with formatted date/day name, weather condition, min temperature (`temperature_2m_min`), and max temperature (`temperature_2m_max`). |
| **F9** | **Manual Refresh** | "Refresh" button re-fetches current & 5-day weather for the currently selected coordinates without re-typing the city. |
| **F10** | **Network & API Error Handling** | Explicit, non-crashing user messages for: no internet / connection error, request timeout, HTTP 4xx/5xx, malformed JSON, or incomplete API payload. |

---

## 3. Reasonable Complementary Features

| ID | Feature | Functional Behavior |
| :--- | :--- | :--- |
| **C1** | **Celsius / Fahrenheit Toggle** | Unit switch (`°C` / `°F`). Converts displayed temperatures immediately (or re-fetches) and persists user preference. |
| **C2** | **Light / Dark Theme Toggle** | Theme switch (`Light` / `Dark`) updating ttk styles and widget colors consistently. |
| **C3** | **Last City Persistence** | Saves last selected location (name, lat, lon, country, admin1) and preferences (`unit`, `theme`) to a local JSON config file in the user's home/app-data directory; auto-loads on startup. |
| **C4** | **Local Timezone Display** | Displays the city's resolved `timezone` and `timezone_abbreviation` (e.g., `Europe/Paris (CET)`). |
| **C5** | **Loading State** | Disables search/refresh controls or shows a loading status indicator while background HTTP requests are in flight. |
| **C6** | **Last Updated Timestamp** | Displays the local date & time of the last successful weather fetch. |

---

## 4. Out-of-Scope (Explicitly Excluded)

- User accounts, login, or cloud sync.
- Paid API keys or commercial weather providers.
- Hourly charts/graphs requiring heavy plotting libraries (`matplotlib`, etc.).
- System tray background daemons or OS notifications.

---

## 5. Attribution Requirement

A subtle footer label (`"Weather data by Open-Meteo.com (CC-BY 4.0)"`) will be included in the UI to comply with Open-Meteo's free tier license.
