# P1 — Technical Limitations (`Python-Task4-BasicWeatherApp`)

1. **Open-Meteo Free Tier SLA & License:** The keyless Open-Meteo API is strictly for non-commercial use under **CC-BY 4.0** (attribution required) with rate limits (600/min, 5,000/h, 10,000/day per IP) and no uptime SLA.
2. **Offline Unit Tests:** All P1 unit tests use mocked HTTP responses (`unittest.mock`); live Open-Meteo connectivity is deferred to P3-C controlled real API checks.
3. **Geocoding Query Minimum Length:** Open-Meteo Geocoding requires at least 2 characters; `WeatherService.search_city` enforces this locally to avoid wasted HTTP requests.
4. **No Forecast Caching:** Weather reports are fetched on demand (startup restoration, city search, or manual Refresh) without local weather caching, respecting the "no unnecessary weather data storage" rule.
