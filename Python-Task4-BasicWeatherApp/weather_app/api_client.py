"""HTTP client for Open-Meteo Geocoding and Forecast APIs."""

from __future__ import annotations

from typing import Any, Optional

import requests

from weather_app.models import ApiResponseError, NetworkError


class OpenMeteoClient:
    """Resilient HTTP client for keyless Open-Meteo APIs."""

    GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
    FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
    DEFAULT_TIMEOUT = 10.0

    def __init__(
        self,
        timeout: float = DEFAULT_TIMEOUT,
        session: Optional[requests.Session] = None,
    ) -> None:
        if timeout <= 0:
            raise ValueError("timeout must be positive")
        self.timeout = float(timeout)
        self._owns_session = session is None
        self._session = session or requests.Session()
        self._session.headers.setdefault(
            "User-Agent",
            "BasicWeatherApp/2.0 (OIBSIP-Python-Task4; +https://open-meteo.com)",
        )

    def __enter__(self) -> OpenMeteoClient:
        return self

    def __exit__(self, exc_type: object, exc_val: object, exc_tb: object) -> None:
        self.close()

    def close(self) -> None:
        """Close the underlying HTTP session if owned by this client."""
        if self._owns_session and self._session is not None:
            self._session.close()

    def _get_json(self, url: str, params: dict[str, Any]) -> dict[str, Any]:
        """Execute a GET request and return validated JSON dictionary."""
        try:
            response = self._session.get(url, params=params, timeout=self.timeout)
        except requests.Timeout as exc:
            raise NetworkError(
                f"Request timed out after {self.timeout:.0f}s while contacting Open-Meteo."
            ) from exc
        except requests.ConnectionError as exc:
            raise NetworkError(
                "Unable to connect to Open-Meteo. Please check your internet connection."
            ) from exc
        except requests.RequestException as exc:
            raise NetworkError(f"Network error while contacting Open-Meteo: {exc}") from exc

        status_code = response.status_code
        if status_code == 429:
            raise ApiResponseError(
                "Open-Meteo rate limit exceeded (HTTP 429). Please wait a moment and try again."
            )
        if status_code >= 400:
            raise ApiResponseError(
                f"Open-Meteo API returned HTTP error {status_code}."
            )

        try:
            payload = response.json()
        except ValueError as exc:
            raise ApiResponseError("Invalid JSON received from Open-Meteo API.") from exc

        if not isinstance(payload, dict):
            raise ApiResponseError("Unexpected JSON root type received from Open-Meteo API.")
        if payload.get("error") is True:
            reason = payload.get("reason") or "Unknown API error"
            raise ApiResponseError(f"Open-Meteo API error: {reason}")
        return payload

    def search_locations(
        self,
        name: str,
        count: int = 5,
        language: str = "en",
    ) -> list[dict[str, Any]]:
        """Query Open-Meteo Geocoding API for matching cities."""
        params = {
            "name": name,
            "count": count,
            "language": language,
            "format": "json",
        }
        payload = self._get_json(self.GEOCODING_URL, params)
        results = payload.get("results")
        if results is None:
            return []
        if not isinstance(results, list):
            raise ApiResponseError("Geocoding response 'results' field must be a list.")
        return results

    def fetch_forecast(
        self,
        latitude: float,
        longitude: float,
        temperature_unit: str = "celsius",
        wind_speed_unit: str = "kmh",
        forecast_days: int = 5,
    ) -> dict[str, Any]:
        """Query Open-Meteo Forecast API for current weather and daily forecast."""
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "current": (
                "temperature_2m,relative_humidity_2m,"
                "apparent_temperature,weather_code,wind_speed_10m,"
                "wind_gusts_10m,precipitation"
            ),
            "daily": "weather_code,temperature_2m_max,temperature_2m_min",
            "forecast_days": forecast_days,
            "temperature_unit": temperature_unit,
            "wind_speed_unit": wind_speed_unit,
            "timezone": "auto",
        }
        return self._get_json(self.FORECAST_URL, params)
