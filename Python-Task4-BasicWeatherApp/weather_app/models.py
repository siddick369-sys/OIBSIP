"""Domain data models and exceptions for Basic Weather App."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from datetime import datetime
from typing import Optional

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class WeatherAppError(Exception):
    """Base exception for all weather application errors."""


class NetworkError(WeatherAppError):
    """Raised on network connectivity failures or HTTP request timeouts."""


class ApiResponseError(WeatherAppError):
    """Raised on non-2xx HTTP status, invalid JSON, or malformed/incomplete API payloads."""


class CityNotFoundError(WeatherAppError):
    """Raised when geocoding returns no matching locations for a query."""


def _validate_finite_number(value: object, field_name: str) -> float:
    """Validate that value is a finite int/float (excluding bool) and return float."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{field_name} must be a numeric value, got {type(value).__name__}")
    num = float(value)
    if not math.isfinite(num):
        raise ValueError(f"{field_name} must be a finite number, got {value!r}")
    return num


def _validate_int(value: object, field_name: str) -> int:
    """Validate that value is an integer (excluding bool)."""
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"{field_name} must be an integer, got {type(value).__name__}")
    return value


@dataclass(frozen=True, slots=True)
class Location:
    """Represents a geocoded city/location."""

    id: Optional[int]
    name: str
    latitude: float
    longitude: float
    country: str = ""
    admin1: str = ""
    timezone: str = "auto"

    def __post_init__(self) -> None:
        if not isinstance(self.name, str) or not self.name.strip():
            raise ValueError("Location name must be a non-empty string")
        lat = _validate_finite_number(self.latitude, "latitude")
        lon = _validate_finite_number(self.longitude, "longitude")
        if not (-90.0 <= lat <= 90.0):
            raise ValueError(f"latitude must be between -90 and 90, got {lat}")
        if not (-180.0 <= lon <= 180.0):
            raise ValueError(f"longitude must be between -180 and 180, got {lon}")
        object.__setattr__(self, "name", self.name.strip())
        object.__setattr__(self, "latitude", lat)
        object.__setattr__(self, "longitude", lon)
        object.__setattr__(self, "country", (self.country or "").strip())
        object.__setattr__(self, "admin1", (self.admin1 or "").strip())
        object.__setattr__(self, "timezone", (self.timezone or "auto").strip() or "auto")

    @property
    def display_label(self) -> str:
        """Return 'City — Region — Country' format for disambiguation and headers."""
        parts = [self.name]
        if self.admin1 and self.admin1.lower() != self.name.lower():
            parts.append(self.admin1)
        if self.country:
            parts.append(self.country)
        return " — ".join(parts)

    def to_dict(self) -> dict[str, object]:
        """Serialize location to a JSON-safe dictionary."""
        return {
            "id": self.id,
            "name": self.name,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "country": self.country,
            "admin1": self.admin1,
            "timezone": self.timezone,
        }

    @classmethod
    def from_dict(cls, data: dict[str, object]) -> Location:
        """Deserialize a Location from a dictionary."""
        if not isinstance(data, dict):
            raise ValueError("Location payload must be a dictionary")
        raw_id = data.get("id")
        loc_id = _validate_int(raw_id, "id") if raw_id is not None else None
        return cls(
            id=loc_id,
            name=str(data.get("name", "")),
            latitude=data.get("latitude"),  # type: ignore[arg-type]
            longitude=data.get("longitude"),  # type: ignore[arg-type]
            country=str(data.get("country") or ""),
            admin1=str(data.get("admin1") or ""),
            timezone=str(data.get("timezone") or "auto"),
        )


@dataclass(frozen=True, slots=True)
class CurrentWeather:
    """Represents current weather conditions."""

    temperature: float
    apparent_temperature: float
    humidity: float
    wind_speed: float
    weather_code: int
    observed_at: str
    wind_gusts: Optional[float] = None
    precipitation: Optional[float] = None

    def __post_init__(self) -> None:
        temp = _validate_finite_number(self.temperature, "temperature")
        app_temp = _validate_finite_number(self.apparent_temperature, "apparent_temperature")
        humidity = _validate_finite_number(self.humidity, "humidity")
        wind = _validate_finite_number(self.wind_speed, "wind_speed")
        code = _validate_int(self.weather_code, "weather_code")
        gusts = (
            _validate_finite_number(self.wind_gusts, "wind_gusts")
            if self.wind_gusts is not None
            else None
        )
        precip = (
            _validate_finite_number(self.precipitation, "precipitation")
            if self.precipitation is not None
            else None
        )

        if not (0.0 <= humidity <= 100.0):
            raise ValueError(f"humidity must be between 0 and 100, got {humidity}")
        if wind < 0.0:
            raise ValueError(f"wind_speed must be non-negative, got {wind}")
        if gusts is not None and gusts < 0.0:
            raise ValueError(f"wind_gusts must be non-negative, got {gusts}")
        if precip is not None and precip < 0.0:
            raise ValueError(f"precipitation must be non-negative, got {precip}")
        if not isinstance(self.observed_at, str) or not self.observed_at.strip():
            raise ValueError("observed_at must be a non-empty ISO timestamp string")

        object.__setattr__(self, "temperature", temp)
        object.__setattr__(self, "apparent_temperature", app_temp)
        object.__setattr__(self, "humidity", humidity)
        object.__setattr__(self, "wind_speed", wind)
        object.__setattr__(self, "weather_code", code)
        object.__setattr__(self, "observed_at", self.observed_at.strip())
        object.__setattr__(self, "wind_gusts", gusts)
        object.__setattr__(self, "precipitation", precip)


@dataclass(frozen=True, slots=True)
class DailyForecast:
    """Represents a single day's forecast summary."""

    date_str: str
    weather_code: int
    temp_max: float
    temp_min: float

    def __post_init__(self) -> None:
        if not isinstance(self.date_str, str) or not _DATE_RE.match(self.date_str.strip()):
            raise ValueError(f"date_str must be YYYY-MM-DD, got {self.date_str!r}")
        code = _validate_int(self.weather_code, "weather_code")
        tmax = _validate_finite_number(self.temp_max, "temp_max")
        tmin = _validate_finite_number(self.temp_min, "temp_min")
        object.__setattr__(self, "date_str", self.date_str.strip())
        object.__setattr__(self, "weather_code", code)
        object.__setattr__(self, "temp_max", tmax)
        object.__setattr__(self, "temp_min", tmin)


@dataclass(frozen=True, slots=True)
class WeatherReport:
    """Complete weather report for a location (current + 5-day daily forecast)."""

    location: Location
    current: CurrentWeather
    daily_forecasts: list[DailyForecast]
    timezone: str
    timezone_abbreviation: str
    utc_offset_seconds: int
    temperature_unit: str
    wind_speed_unit: str
    fetched_at: datetime

    def __post_init__(self) -> None:
        if not isinstance(self.location, Location):
            raise ValueError("location must be a Location instance")
        if not isinstance(self.current, CurrentWeather):
            raise ValueError("current must be a CurrentWeather instance")
        if not isinstance(self.daily_forecasts, list) or not all(
            isinstance(d, DailyForecast) for d in self.daily_forecasts
        ):
            raise ValueError("daily_forecasts must be a list of DailyForecast instances")
        _validate_int(self.utc_offset_seconds, "utc_offset_seconds")
