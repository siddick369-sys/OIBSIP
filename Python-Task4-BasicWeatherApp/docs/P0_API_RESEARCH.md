# P0 — Open-Meteo API Research & Verification

**Provider:** Open-Meteo (Keyless, Free Non-Commercial Tier under CC-BY 4.0)  
**Official Documentation Consulted:** `https://open-meteo.com/en/docs` and `https://open-meteo.com/en/docs/geocoding-api`  

---

## 1. Geocoding API (City Search)

- **Endpoint:** `https://geocoding-api.open-meteo.com/v1/search`
- **HTTP Method:** `GET`
- **Authentication:** None required.

### Retained Query Parameters
| Parameter | Type | Required | Value / Default | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `name` | String | Yes | User city query (min 2 chars recommended) | City name or postal code (e.g., `Paris`, `Berlin,Germany`) |
| `count` | Integer | No | `5` (API default `10`, range `1–100`) | Retrieve top matching locations for disambiguation |
| `language` | String | No | `en` (or `fr`) | Localized city/country names |
| `format` | String | No | `json` | JSON response format |

### Example Request
```text
GET https://geocoding-api.open-meteo.com/v1/search?name=Berlin&count=5&language=en&format=json
```

### Example Redacted Response
```json
{
  "generationtime_ms": 0.233,
  "results": [
    {
      "id": 2950159,
      "name": "Berlin",
      "latitude": 52.52437,
      "longitude": 13.41053,
      "elevation": 74.0,
      "feature_code": "PPLC",
      "country_code": "DE",
      "timezone": "Europe/Berlin",
      "population": 3426354,
      "country": "Germany",
      "admin1": "State of Berlin"
    }
  ]
}
```
*Note:* When no city matches, Open-Meteo returns JSON without a `"results"` key (or an empty `"results": []` array). The client must handle both cases explicitly.

---

## 2. Weather Forecast API (Current + 5-Day Daily)

- **Endpoint:** `https://api.open-meteo.com/v1/forecast`
- **HTTP Method:** `GET`
- **Authentication:** None required.

### Retained Query Parameters
| Parameter | Type | Required | Retained Value | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `latitude` | Float | Yes | From Geocoding | WGS84 latitude |
| `longitude` | Float | Yes | From Geocoding | WGS84 longitude |
| `current` | String (CSV) | No | `temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` | Current weather metrics |
| `daily` | String (CSV) | No | `weather_code,temperature_2m_max,temperature_2m_min` | Daily 5-day forecast metrics |
| `forecast_days` | Integer | No | `5` (API default `7`, range `0–16`) | Restrict daily forecast to 5 days |
| `temperature_unit` | String | No | `celsius` (default) or `fahrenheit` | Temperature unit |
| `wind_speed_unit` | String | No | `kmh` (default) or `mph` | Wind speed unit (`kmh`, `ms`, `mph`, `kn` supported) |
| `timezone` | String | Required with `daily` | `auto` | Auto-resolves city local timezone and `utc_offset_seconds` |

### Example Request
```text
GET https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=5&temperature_unit=celsius&wind_speed_unit=kmh&timezone=auto
```

### Example Redacted Response
```json
{
  "latitude": 52.52,
  "longitude": 13.41,
  "generationtime_ms": 0.19,
  "utc_offset_seconds": 7200,
  "timezone": "Europe/Berlin",
  "timezone_abbreviation": "CEST",
  "elevation": 38.0,
  "current_units": {
    "time": "iso8601",
    "interval": "seconds",
    "temperature_2m": "°C",
    "relative_humidity_2m": "%",
    "apparent_temperature": "°C",
    "weather_code": "wmo code",
    "wind_speed_10m": "km/h"
  },
  "current": {
    "time": "2026-06-06T12:00",
    "interval": 900,
    "temperature_2m": 19.5,
    "relative_humidity_2m": 48,
    "apparent_temperature": 19.1,
    "weather_code": 3,
    "wind_speed_10m": 12.4
  },
  "daily_units": {
    "time": "iso8601",
    "weather_code": "wmo code",
    "temperature_2m_max": "°C",
    "temperature_2m_min": "°C"
  },
  "daily": {
    "time": ["2026-06-06", "2026-06-07", "2026-06-08", "2026-06-09", "2026-06-10"],
    "weather_code": [3, 1, 61, 2, 0],
    "temperature_2m_max": [21.2, 23.5, 19.0, 20.4, 24.1],
    "temperature_2m_min": [11.1, 12.4, 10.8, 11.5, 13.0]
  }
}
```

---

## 3. WMO Weather Interpretation Codes (`weather_code`)

Verified against Open-Meteo WMO Code Table 4677 documentation:

| Code(s) | Official Description | UI Category |
| :--- | :--- | :--- |
| `0` | Clear sky | Clear |
| `1`, `2`, `3` | Mainly clear, Partly cloudy, Overcast | Cloudy |
| `45`, `48` | Fog, Depositing rime fog | Fog |
| `51`, `53`, `55` | Drizzle: Light, Moderate, Dense | Drizzle |
| `56`, `57` | Freezing Drizzle: Light, Dense | Freezing Drizzle |
| `61`, `63`, `65` | Rain: Slight, Moderate, Heavy | Rain |
| `66`, `67` | Freezing Rain: Light, Heavy | Freezing Rain |
| `71`, `73`, `75` | Snow fall: Slight, Moderate, Heavy | Snow |
| `77` | Snow grains | Snow |
| `80`, `81`, `82` | Rain showers: Slight, Moderate, Violent | Showers |
| `85`, `86` | Snow showers: Slight, Heavy | Snow Showers |
| `95` | Thunderstorm: Slight or moderate | Thunderstorm |
| `96`, `99` | Thunderstorm with slight / heavy hail | Thunderstorm + Hail |

---

## 4. Usage Limits & Terms of Use

- **Free Tier Rate Limits (per IP / app):**
  - **600** calls / minute
  - **5,000** calls / hour
  - **10,000** calls / day
- **License & Attribution:** Free tier is strictly for **non-commercial** use under **CC-BY 4.0** (attribution to Open-Meteo must be displayed in the UI/README).
- **SLA:** No uptime or accuracy SLA on the free tier; client must handle HTTP 429 / 5xx / timeouts gracefully.
