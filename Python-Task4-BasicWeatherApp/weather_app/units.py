"""Unit conversion and formatting helpers for temperature and wind speed."""

from __future__ import annotations

TEMP_CELSIUS = "celsius"
TEMP_FAHRENHEIT = "fahrenheit"
VALID_TEMP_UNITS = (TEMP_CELSIUS, TEMP_FAHRENHEIT)

WIND_KMH = "kmh"
WIND_MPH = "mph"
VALID_WIND_UNITS = (WIND_KMH, WIND_MPH)

_KMH_TO_MPH_FACTOR = 0.621371192237334


def celsius_to_fahrenheit(celsius: float) -> float:
    """Convert degrees Celsius to Fahrenheit."""
    return (celsius * 9.0 / 5.0) + 32.0


def fahrenheit_to_celsius(fahrenheit: float) -> float:
    """Convert degrees Fahrenheit to Celsius."""
    return (fahrenheit - 32.0) * 5.0 / 9.0


def convert_temperature(value: float, from_unit: str, to_unit: str) -> float:
    """Convert temperature between 'celsius' and 'fahrenheit'."""
    if from_unit not in VALID_TEMP_UNITS:
        raise ValueError(f"Unsupported source temperature unit: {from_unit!r}")
    if to_unit not in VALID_TEMP_UNITS:
        raise ValueError(f"Unsupported target temperature unit: {to_unit!r}")
    if from_unit == to_unit:
        return float(value)
    if from_unit == TEMP_CELSIUS:
        return celsius_to_fahrenheit(value)
    return fahrenheit_to_celsius(value)


def kmh_to_mph(kmh: float) -> float:
    """Convert kilometers per hour to miles per hour."""
    return kmh * _KMH_TO_MPH_FACTOR


def mph_to_kmh(mph: float) -> float:
    """Convert miles per hour to kilometers per hour."""
    return mph / _KMH_TO_MPH_FACTOR


def convert_wind_speed(value: float, from_unit: str, to_unit: str) -> float:
    """Convert wind speed between 'kmh' and 'mph'."""
    if from_unit not in VALID_WIND_UNITS:
        raise ValueError(f"Unsupported source wind unit: {from_unit!r}")
    if to_unit not in VALID_WIND_UNITS:
        raise ValueError(f"Unsupported target wind unit: {to_unit!r}")
    if from_unit == to_unit:
        return float(value)
    if from_unit == WIND_KMH:
        return kmh_to_mph(value)
    return mph_to_kmh(value)


def temperature_symbol(unit: str) -> str:
    """Return display symbol for temperature unit."""
    return "°F" if unit == TEMP_FAHRENHEIT else "°C"


def wind_speed_label(unit: str) -> str:
    """Return display label for wind speed unit."""
    return "mph" if unit == WIND_MPH else "km/h"


def format_temperature(value: float, unit: str, decimals: int = 1) -> str:
    """Format temperature value with unit symbol."""
    return f"{value:.{decimals}f}{temperature_symbol(unit)}"


def format_wind_speed(value: float, unit: str, decimals: int = 1) -> str:
    """Format wind speed value with unit label."""
    return f"{value:.{decimals}f} {wind_speed_label(unit)}"
