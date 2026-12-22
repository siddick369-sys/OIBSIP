# User Guide — Basic Weather App (EN)

## 1. Launch
Run `python app.py` from `Python-Task4-BasicWeatherApp`.

## 2. Search for a City
1. Type at least 2 characters into the search bar (e.g., `Paris`, `Berlin, Germany`, `Tokyo`).
2. Press **Enter** or click **Search**.
3. If multiple cities match, choose the intended one from the disambiguation list (`City — Region — Country`) and click **Select** (or double-click).

## 3. Reading Weather Data
- **Current Weather Card:** Dominant temperature, condition icon & description, feels-like temperature, relative humidity (`%`), wind speed, and local city time.
- **5-Day Forecast:** Five daily cards showing day/date, weather indicator, condition description, and min/max temperatures.

## 4. Preferences (Auto-Saved)
- **°C / °F:** Toggle temperature unit.
- **km/h / mph:** Toggle wind speed unit independently.
- **EN / FR:** Toggle interface language.
- **Light / Dark:** Toggle visual theme.
- Preferences and last city are stored in `%LOCALAPPDATA%\BasicWeatherApp\config.json`.

## 5. Refresh & Error Handling
- Click **Refresh** in the footer to re-fetch weather for the active city.
- Network errors, timeouts, HTTP errors, and unknown cities display a clear non-blocking banner.
