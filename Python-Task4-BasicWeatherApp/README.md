# Basic Weather App — OIBSIP Python Task 4

A modern, keyless, bilingual (EN/FR) Windows desktop weather application built with **Python 3.11**, **Tkinter / ttk**, and the **Open-Meteo** API.

---

## Features

- **City Search & Disambiguation:** Search any city worldwide (`count=5` results) with explicit disambiguation (`City — Region — Country`) when multiple matches exist.
- **Current Weather:** Dominant temperature display, weather condition & icon, apparent ("feels like") temperature, relative humidity (`%`), wind speed, and local city time & timezone.
- **5-Day Forecast:** Five daily forecast cards with weekday/date, weather indicator, condition description, and min/max temperatures.
- **Independent Unit Toggles:** Switch **°C / °F** and **km/h / mph** independently with instant UI updates.
- **Light & Dark Themes:** Modern high-contrast Light and Dark themes.
- **Bilingual UI (EN / FR):** Instant English/French switching.
- **Persistent Preferences:** Automatically saves last selected city, units, theme, and language under `%LOCALAPPDATA%\BasicWeatherApp\config.json` using atomic writes.
- **Non-Blocking & Resilient:** Background worker threads (`threading.Thread` + `queue.Queue` + `root.after`) keep the UI responsive, with explicit handling for timeouts, network errors, HTTP 429/5xx, and invalid API payloads.

---

## Screenshots

| Light Theme (Current + 5-Day) | Dark Theme |
| :---: | :---: |
| ![Light Theme](screenshots/final/01_main_light_celsius.png) | ![Dark Theme](screenshots/final/02_theme_dark.png) |

| Disambiguation & Fahrenheit | Network Error Handling |
| :---: | :---: |
| ![Disambiguation](screenshots/final/04_disambiguation.png) | ![Network Error](screenshots/final/05_network_error.png) |

---

## Technologies & Architecture

- **Language:** Python 3.11+
- **GUI:** `tkinter` / `ttk` (standard library)
- **HTTP Client:** `requests` (`>=2.31.0,<3.0.0`)
- **Testing:** `unittest` & `unittest.mock` (100% offline test suite)

```text
Python-Task4-BasicWeatherApp/
├── app.py                  # Entry point (Windows DPI-aware)
├── requirements.txt        # Runtime dependency (requests)
├── weather_app/
│   ├── models.py           # Validated dataclasses & domain exceptions
│   ├── weather_codes.py    # WMO Code Table 4677 (EN/FR + symbols)
│   ├── units.py            # Celsius/Fahrenheit & km/h/mph conversions
│   ├── api_client.py       # OpenMeteoClient (10s timeout, error mapping)
│   ├── weather_service.py  # Geocoding & 5-day forecast orchestration
│   ├── config.py           # Atomic JSON config in %LOCALAPPDATA%
│   └── ui/
│       ├── theme.py        # Light & Dark ttk palettes
│       └── main_window.py  # MainWindow + non-blocking worker queue
├── tests/                  # Offline unittest suite (36 tests)
├── screenshots/final/      # Real Windows application screenshots
└── docs/                   # P0–P3 engineering, audit & test reports
```

---

## Installation & Launch

### Prerequisites
- Python **3.11** (with Tkinter/Tcl 8.6)

### Setup
```powershell
cd Python-Task4-BasicWeatherApp
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### Run the Application
```powershell
python app.py
```

### Run Offline Unit Tests
```powershell
python -m unittest discover -s tests -v
```

---

## Weather Provider & Attribution

- **Provider:** [Open-Meteo](https://open-meteo.com/) (Geocoding API & Forecast API) — no API key required.
- **Attribution:** Weather data by Open-Meteo.com (**CC-BY 4.0**).
- **Terms & Limits:** Free tier is intended for non-commercial use (600 calls/min, 5,000 calls/hour, 10,000 calls/day per IP) with no uptime SLA.

---

## Known Limitations

- Requires an active Internet connection to fetch live weather data (no offline weather cache).
- City search requires at least 2 characters (Open-Meteo Geocoding constraint).
- Free Open-Meteo tier provides no uptime SLA and is restricted to non-commercial use.
