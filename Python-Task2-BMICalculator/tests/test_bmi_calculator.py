"""Unit tests for BMI calculation, rounding, classification boundaries, and validation."""

import unittest

from app.bmi_calculator import BMIValidationError, calculate_bmi


class TestBMICalculator(unittest.TestCase):
    """Tests covering standard calculations, exact boundaries, and invalid inputs."""

    def test_valid_calculation_and_two_decimals(self) -> None:
        result = calculate_bmi("70", "1.75")
        self.assertEqual(result.bmi, 22.86)
        self.assertEqual(result.bmi_display, "22.86")
        self.assertEqual(result.category, "Normal")

    def test_underweight_below_18_5(self) -> None:
        # 50 / (1.70^2) = 17.30
        result = calculate_bmi(50, 1.70)
        self.assertLess(result.bmi, 18.5)
        self.assertEqual(result.category, "Underweight")

    def test_boundary_exact_18_5_is_normal(self) -> None:
        # 74 / (2.0^2) = 18.50
        result = calculate_bmi(74.0, 2.0)
        self.assertEqual(result.bmi, 18.5)
        self.assertEqual(result.bmi_display, "18.50")
        self.assertEqual(result.category, "Normal")

    def test_boundary_exact_25_is_overweight(self) -> None:
        # 100 / (2.0^2) = 25.00
        result = calculate_bmi(100.0, 2.0)
        self.assertEqual(result.bmi, 25.0)
        self.assertEqual(result.bmi_display, "25.00")
        self.assertEqual(result.category, "Overweight")

    def test_boundary_exact_30_is_obese(self) -> None:
        # 120 / (2.0^2) = 30.00
        result = calculate_bmi(120.0, 2.0)
        self.assertEqual(result.bmi, 30.0)
        self.assertEqual(result.bmi_display, "30.00")
        self.assertEqual(result.category, "Obese")

    def test_negative_values_rejected(self) -> None:
        with self.assertRaises(BMIValidationError):
            calculate_bmi(-70, 1.75)
        with self.assertRaises(BMIValidationError):
            calculate_bmi(70, -1.75)

    def test_zero_values_rejected(self) -> None:
        with self.assertRaises(BMIValidationError):
            calculate_bmi(0, 1.75)
        with self.assertRaises(BMIValidationError):
            calculate_bmi(70, 0)

    def test_non_numeric_text_rejected(self) -> None:
        with self.assertRaises(BMIValidationError):
            calculate_bmi("abc", "1.75")
        with self.assertRaises(BMIValidationError):
            calculate_bmi("70", "xyz")

    def test_empty_strings_rejected(self) -> None:
        with self.assertRaises(BMIValidationError):
            calculate_bmi("", "1.75")
        with self.assertRaises(BMIValidationError):
            calculate_bmi("70", "   ")

    def test_extremely_large_or_non_finite_values_rejected(self) -> None:
        with self.assertRaises(BMIValidationError):
            calculate_bmi("9999999", "1.75")
        with self.assertRaises(BMIValidationError):
            calculate_bmi("70", "999")
        with self.assertRaises(BMIValidationError):
            calculate_bmi("inf", "1.75")
        with self.assertRaises(BMIValidationError):
            calculate_bmi("nan", "1.75")


if __name__ == "__main__":
    unittest.main()
