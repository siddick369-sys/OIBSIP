"""Unit tests for international unit conversions and validation."""

import unittest

from app.bmi_calculator import BMIValidationError, calculate_bmi
from app.units import (
    UnitValidationError,
    convert_height_from_m,
    convert_height_to_m,
    convert_weight_from_kg,
    convert_weight_to_kg,
    parse_and_convert_height,
    parse_and_convert_weight,
)


class TestUnits(unittest.TestCase):
    """Tests covering kg/lb and m/cm/in conversions, round-trips, and edge cases."""

    def test_kg_to_lb_and_lb_to_kg_round_trip(self) -> None:
        lb = convert_weight_from_kg(70.0, "lb")
        self.assertAlmostEqual(lb, 154.3235835, places=5)
        kg = convert_weight_to_kg(lb, "lb")
        self.assertAlmostEqual(kg, 70.0, places=6)

    def test_m_cm_in_conversions_and_round_trip(self) -> None:
        self.assertAlmostEqual(convert_height_from_m(1.75, "cm"), 175.0, places=6)
        self.assertAlmostEqual(convert_height_to_m(175.0, "cm"), 1.75, places=6)

        inches = convert_height_from_m(1.75, "in")
        self.assertAlmostEqual(inches, 68.8976378, places=5)
        self.assertAlmostEqual(convert_height_to_m(inches, "in"), 1.75, places=6)

    def test_imperial_example_matches_metric_bmi_within_tolerance(self) -> None:
        metric_bmi = calculate_bmi(70.0, 1.75).bmi
        imperial_weight_kg = parse_and_convert_weight("154.32", "lb")
        imperial_height_m = parse_and_convert_height("68.9", "in")
        imperial_bmi = calculate_bmi(imperial_weight_kg, imperial_height_m).bmi

        self.assertLessEqual(abs(imperial_bmi - metric_bmi), 0.01)

    def test_invalid_units_rejected(self) -> None:
        with self.assertRaises(UnitValidationError):
            convert_weight_to_kg(70.0, "stone")
        with self.assertRaises(UnitValidationError):
            convert_height_to_m(1.75, "ft")
        with self.assertRaises(UnitValidationError):
            parse_and_convert_weight("70", "oz")
        with self.assertRaises(UnitValidationError):
            parse_and_convert_height("175", "mm")

    def test_non_finite_zero_negative_and_empty_rejected(self) -> None:
        for bad in ("", "  ", "abc", "0", "-5", "nan", "inf", "-inf"):
            with self.assertRaises(BMIValidationError):
                parse_and_convert_weight(bad, "lb")
            with self.assertRaises(BMIValidationError):
                parse_and_convert_height(bad, "in")

        with self.assertRaises(UnitValidationError):
            convert_weight_to_kg(float("nan"), "kg")
        with self.assertRaises(UnitValidationError):
            convert_height_from_m(float("inf"), "cm")

    def test_realistic_canonical_bounds_enforced_after_conversion(self) -> None:
        # 2500 lb > 1000 kg limit; 350 cm > 3.0 m limit
        with self.assertRaises(BMIValidationError):
            parse_and_convert_weight("2500", "lb")
        with self.assertRaises(BMIValidationError):
            parse_and_convert_height("350", "cm")
        with self.assertRaises(BMIValidationError):
            parse_and_convert_height("150", "in")

        # Valid realistic imperial values pass
        self.assertAlmostEqual(parse_and_convert_height("180", "cm"), 1.80, places=6)


if __name__ == "__main__":
    unittest.main()
