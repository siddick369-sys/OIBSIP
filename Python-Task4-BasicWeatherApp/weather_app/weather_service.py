"""Business logic service orchestrating Open-Meteo geocoding and weather retrieval."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from weather_app.api_client import OpenMeteoClient
from weather_app.models import (
    ApiResponseError,
    CityNotFoundError,
    CurrentWeather,
    DailyForecast,
    Location,
    WeatherReport,
)
from weather_app.units import (
    TEMP_CELSIUS,
    VALID_TEMP_UNITS,
    VALID_WIND_UNITS,
    WIND_KMH,
)


class WeatherService:
    """High-level weather operations with strict payload validation."""

    EXPECTED_FORECAST_DAYS = 5

    def __init__(self, client: Optional[OpenMeteoClient] = None) -> None:
        self._owns_client = client is None
        self._client = client or OpenMeteoClient()

    def close(self) -> None:
        """Close owned API client."""
        if self._owns_client:
            self._client.close()

    def search_city(self, query: str, language: str = "en", count: int = 5) -> list[Location]:
        """Search for cities matching query. Preserves multiple results for disambiguation."""
        cleaned = (query or "").strip()
        if len(cleaned) < 2:
            raise ValueError("Please enter at least 2 characters for the city name.")

        raw_results = self._client.search_locations(cleaned, count=count, language=language)
        if not raw_results:
            raise CityNotFoundError(f"No city found matching '{cleaned}'.")

        locations: list[Location] = []
        for item in raw_results:
            if not isinstance(item, dict):
                raise ApiResponseError("Invalid location entry in geocoding response.")
            try:
                loc = Location(
                    id=item.get("id"),
                    name=item.get("name", ""),
                    latitude=item.get("latitude"),  # type: ignore[arg-type]
                    longitude=item.get("longitude"),  # type: ignore[arg-type]
                    country=str(item.get("country") or ""),
                    admin1=str(item.get("admin1") or ""),
                    timezone=str(item.get("timezone") or "auto"),
                )
            except (TypeError, ValueError) as exc:
                raise ApiResponseError(f"Malformed location data from API: {exc}") from exc
            locations.append(loc)

        return locations

    def get_weather(
        self,
        location: Location,
        temperature_unit: str = TEMP_CELSIUS,
        wind_speed_unit: str = WIND_KMH,
    ) -> WeatherReport:
        """Fetch and validate current weather and 5-day forecast for a Location."""
        if temperature_unit not in VALID_TEMP_UNITS:
            raise ValueError(f"Invalid temperature unit: {temperature_unit!r}")
        if wind_speed_unit not in VALID_WIND_UNITS:
            raise ValueError(f"Invalid wind speed unit: {wind_speed_unit!r}")

        payload = self._client.fetch_forecast(
            latitude=location.latitude,
            longitude=location.longitude,
            temperature_unit=temperature_unit,
            wind_speed_unit=wind_speed_unit,
            forecast_days=self.EXPECTED_FORECAST_DAYS,
        )
        return self._parse_weather_report(
            payload=payload,
            location=location,
            temperature_unit=temperature_unit,
            wind_speed_unit=wind_speed_unit,
        )

    def _parse_weather_report(
        self,
        payload: dict[str, Any],
        location: Location,
        temperature_unit: str,
        wind_speed_unit: str,
    ) -> WeatherReport:
        """Validate and map raw Open-Meteo Forecast JSON into WeatherReport."""
        current_raw = payload.get("current")
        if not isinstance(current_raw, dict):
            raise ApiResponseError("API response is missing 'current' weather data.")

        required_current = (
            "temperature_2m",
            "apparent_temperature",
            "relative_humidity_2m",
            "wind_speed_10m",
            "weather_code",
            "time",
        )
        for key in required_current:
            if key not in current_raw or current_raw[key] is None:
                raise ApiResponseError(f"API response is missing current.{key}.")

        try:
            current = CurrentWeather(
                temperature=current_raw["temperature_2m"],
                apparent_temperature=current_raw["apparent_temperature"],
                humidity=current_raw["relative_humidity_2m"],
                wind_speed=current_raw["wind_speed_10m"],
                weather_code=current_raw["weather_code"],
                observed_at=current_raw["time"],
                wind_gusts=current_raw.get("wind_gusts_10m"),
                precipitation=current_raw.get("precipitation"),
            )
        except ValueError as exc:
            raise ApiResponseError(f"Invalid current weather value in API response: {exc}") from exc

        daily_raw = payload.get("daily")
        if not isinstance(daily_raw, dict):
            raise ApiResponseError("API response is missing 'daily' forecast data.")

        daily_keys = ("time", "weather_code", "temperature_2m_max", "temperature_2m_min")
        for key in daily_keys:
            if not isinstance(daily_raw.get(key), list):
                raise ApiResponseError(f"API response is missing daily.{key} list.")

        dates = daily_raw["time"]
        codes = daily_raw["weather_code"]
        tmax_list = daily_raw["temperature_2m_max"]
        tmin_list = daily_raw["temperature_2m_min"]

        lengths = {len(dates), len(codes), len(tmax_list), len(tmin_list)}
        if len(lengths) != 1:
            raise ApiResponseError("Inconsistent array lengths in daily forecast data.")

        day_count = len(dates)
        if day_count < self.EXPECTED_FORECAST_DAYS:
            raise ApiResponseError(
                f"Expected {self.EXPECTED_FORECAST_DAYS} daily forecast entries, got {day_count}."
            )

        daily_forecasts: list[DailyForecast] = []
        for idx in range(self.EXPECTED_FORECAST_DAYS):
            if any(
                val is None
                for val in (dates[idx], codes[idx], tmax_list[idx], tmin_list[idx])
            ):
                raise ApiResponseError(f"Incomplete daily forecast entry at index {idx}.")
            try:
                daily_forecasts.append(
                    DailyForecast(
                        date_str=dates[idx],
                        weather_code=codes[idx],
                        temp_max=tmax_list[idx],
                        temp_min=tmin_list[idx],
                    )
                )
            except ValueError as exc:
                raise ApiResponseError(
                    f"Invalid daily forecast value at index {idx}: {exc}"
                ) from exc

        tz_name = payload.get("timezone")
        tz_abbr = payload.get("timezone_abbreviation")
        utc_offset = payload.get("utc_offset_seconds")
        if not isinstance(tz_name, str) or not tz_name.strip():
            tz_name = location.timezone or "UTC"
        if not isinstance(tz_abbr, str):
            tz_abbr = ""
        if isinstance(utc_offset, bool) or not isinstance(utc_offset, int):
            utc_offset = 0

        return WeatherReport(
            location=location,
            current=current,
            daily_forecasts=daily_forecasts,
            timezone=tz_name.strip(),
            timezone_abbreviation=tz_abbr.strip(),
            utc_offset_seconds=utc_offset,
            temperature_unit=temperature_unit,
            wind_speed_unit=wind_speed_unit,
            fetched_at=datetime.now(),
        )
