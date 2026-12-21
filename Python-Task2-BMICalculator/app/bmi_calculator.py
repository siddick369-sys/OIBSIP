"""Pure domain logic for BMI validation, calculation, and classification."""

from __future__ import annotations

import math
from dataclasses import dataclass


MAX_WEIGHT_KG = 1000.0
MAX_HEIGHT_M = 3.0


class BMIValidationError(ValueError):
    """Raised when weight or height input fails validation."""


@dataclass(frozen=True)
class BMICategoryInfo:
    """Metadata describing a BMI health category and its accessible UI palette."""

    name: str
    color: str
    bg_color: str
    border_color: str
    description: str


@dataclass(frozen=True)
class BMIResult:
    """Validated BMI calculation result."""

    weight_kg: float
    height_m: float
    bmi: float
    category: str
    color: str
    bg_color: str
    border_color: str
    description: str

    @property
    def bmi_display(self) -> str:
        """Return BMI formatted to exactly two decimal places."""
        return f"{self.bmi:.2f}"


CATEGORIES: dict[str, BMICategoryInfo] = {
    "Underweight": BMICategoryInfo(
        name="Underweight",
        color="#1D4ED8",
        bg_color="#EFF6FF",
        border_color="#93C5FD",
        description="BMI is below 18.5 (Underweight range).",
    ),
    "Normal": BMICategoryInfo(
        name="Normal",
        color="#15803D",
        bg_color="#F0FDF4",
        border_color="#86EFAC",
        description="BMI is between 18.5 and 24.9 (Normal range).",
    ),
    "Overweight": BMICategoryInfo(
        name="Overweight",
        color="#B45309",
        bg_color="#FFFBEB",
        border_color="#FCD34D",
        description="BMI is between 25.0 and 29.9 (Overweight range).",
    ),
    "Obese": BMICategoryInfo(
        name="Obese",
        color="#B91C1C",
        bg_color="#FEF2F2",
        border_color="#FCA5A5",
        description="BMI is 30.0 or higher (Obese range).",
    ),
}


def parse_positive_float(raw_value: object, field_name: str) -> float:
    """Parse and validate a strictly positive finite floating-point number."""
    if isinstance(raw_value, bool) or raw_value is None:
        raise BMIValidationError(f"{field_name} must be a valid number.")

    if isinstance(raw_value, (int, float)):
        value = float(raw_value)
    elif isinstance(raw_value, str):
        stripped = raw_value.strip()
        if not stripped:
            raise BMIValidationError(f"{field_name} is required.")
        try:
            value = float(stripped)
        except ValueError as exc:
            raise BMIValidationError(f"{field_name} must be a valid number.") from exc
    else:
        raise BMIValidationError(f"{field_name} must be a valid number.")

    if not math.isfinite(value):
        raise BMIValidationError(f"{field_name} must be a finite number.")
    if value < 0:
        raise BMIValidationError(f"{field_name} cannot be negative.")
    if value == 0:
        raise BMIValidationError(f"{field_name} must be greater than zero.")
    return value


def parse_measurement(raw_value: object, field_name: str, max_value: float, unit: str) -> float:
    """Parse and validate a numeric measurement (strictly positive, finite, and within bounds)."""
    value = parse_positive_float(raw_value, field_name)
    if value > max_value:
        raise BMIValidationError(f"{field_name} must not exceed {max_value:g} {unit}.")
    return value


def classify_bmi(bmi: float) -> BMICategoryInfo:
    """Classify a numeric BMI value into its standard category."""
    if bmi < 18.5:
        return CATEGORIES["Underweight"]
    if bmi < 25.0:
        return CATEGORIES["Normal"]
    if bmi < 30.0:
        return CATEGORIES["Overweight"]
    return CATEGORIES["Obese"]


def calculate_bmi(weight_input: object, height_input: object) -> BMIResult:
    """Validate inputs, compute BMI = weight_kg / (height_m ** 2), and classify."""
    weight_kg = parse_measurement(weight_input, "Weight", MAX_WEIGHT_KG, "kg")
    height_m = parse_measurement(height_input, "Height", MAX_HEIGHT_M, "m")

    raw_bmi = weight_kg / (height_m * height_m)
    if not math.isfinite(raw_bmi):
        raise BMIValidationError("Calculated BMI is out of valid numeric range.")

    rounded_bmi = round(raw_bmi, 2)
    category_info = classify_bmi(rounded_bmi)

    return BMIResult(
        weight_kg=weight_kg,
        height_m=height_m,
        bmi=rounded_bmi,
        category=category_info.name,
        color=category_info.color,
        bg_color=category_info.bg_color,
        border_color=category_info.border_color,
        description=category_info.description,
    )
