"""International unit conversion helpers with canonical metric (kg, m) output."""

from __future__ import annotations

import math

from app.bmi_calculator import (
    BMIValidationError,
    MAX_HEIGHT_M,
    MAX_WEIGHT_KG,
    parse_positive_float,
)

LB_TO_KG = 0.45359237
INCH_TO_M = 0.0254
CM_TO_M = 0.01

WEIGHT_UNITS: tuple[str, ...] = ("kg", "lb")
HEIGHT_UNITS: tuple[str, ...] = ("m", "cm", "in")

_WEIGHT_FACTORS_TO_KG: dict[str, float] = {
    "kg": 1.0,
    "lb": LB_TO_KG,
}

_HEIGHT_FACTORS_TO_M: dict[str, float] = {
    "m": 1.0,
    "cm": CM_TO_M,
    "in": INCH_TO_M,
}


class UnitValidationError(BMIValidationError):
    """Raised when an unsupported unit or invalid measurement is provided."""


def _validate_unit(unit: object, supported: dict[str, float], kind: str) -> str:
    if not isinstance(unit, str) or unit not in supported:
        allowed = ", ".join(supported.keys())
        raise UnitValidationError(f"Unsupported {kind} unit '{unit}'. Expected one of: {allowed}.")
    return unit


def convert_weight_to_kg(value: float, unit: str) -> float:
    """Convert a numeric weight from 'kg' or 'lb' to canonical kilograms."""
    checked_unit = _validate_unit(unit, _WEIGHT_FACTORS_TO_KG, "weight")
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise UnitValidationError("Weight must be a finite number.")
    return float(value) * _WEIGHT_FACTORS_TO_KG[checked_unit]


def convert_weight_from_kg(kg: float, unit: str) -> float:
    """Convert a canonical kilogram weight to 'kg' or 'lb'."""
    checked_unit = _validate_unit(unit, _WEIGHT_FACTORS_TO_KG, "weight")
    if isinstance(kg, bool) or not isinstance(kg, (int, float)) or not math.isfinite(kg):
        raise UnitValidationError("Weight must be a finite number.")
    return float(kg) / _WEIGHT_FACTORS_TO_KG[checked_unit]


def convert_height_to_m(value: float, unit: str) -> float:
    """Convert a numeric height from 'm', 'cm', or 'in' to canonical meters."""
    checked_unit = _validate_unit(unit, _HEIGHT_FACTORS_TO_M, "height")
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise UnitValidationError("Height must be a finite number.")
    return float(value) * _HEIGHT_FACTORS_TO_M[checked_unit]


def convert_height_from_m(meters: float, unit: str) -> float:
    """Convert a canonical meter height to 'm', 'cm', or 'in'."""
    checked_unit = _validate_unit(unit, _HEIGHT_FACTORS_TO_M, "height")
    if isinstance(meters, bool) or not isinstance(meters, (int, float)) or not math.isfinite(meters):
        raise UnitValidationError("Height must be a finite number.")
    return float(meters) / _HEIGHT_FACTORS_TO_M[checked_unit]


def parse_and_convert_weight(raw_value: object, unit: str = "kg") -> float:
    """Validate weight input in the given unit and return canonical kilograms."""
    _validate_unit(unit, _WEIGHT_FACTORS_TO_KG, "weight")
    numeric = parse_positive_float(raw_value, "Weight")
    kg = convert_weight_to_kg(numeric, unit)
    if kg > MAX_WEIGHT_KG:
        raise BMIValidationError(
            f"Weight must not exceed {MAX_WEIGHT_KG:g} kg ({convert_weight_from_kg(MAX_WEIGHT_KG, 'lb'):.2f} lb)."
        )
    return kg


def parse_and_convert_height(raw_value: object, unit: str = "m") -> float:
    """Validate height input in the given unit and return canonical meters."""
    _validate_unit(unit, _HEIGHT_FACTORS_TO_M, "height")
    numeric = parse_positive_float(raw_value, "Height")
    meters = convert_height_to_m(numeric, unit)
    if meters > MAX_HEIGHT_M:
        raise BMIValidationError(
            f"Height must not exceed {MAX_HEIGHT_M:g} m ({convert_height_from_m(MAX_HEIGHT_M, 'cm'):.0f} cm)."
        )
    return meters


def format_weight(kg: float, unit: str = "kg") -> str:
    """Format canonical kilograms for display in the requested weight unit."""
    return f"{convert_weight_from_kg(kg, unit):.2f}"


def format_height(meters: float, unit: str = "m") -> str:
    """Format canonical meters for display in the requested height unit."""
    return f"{convert_height_from_m(meters, unit):.2f}"
