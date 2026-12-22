"""Unit tests for password_generator.strength."""

from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.config import PasswordOptions
from password_generator.strength import evaluate_strength
from password_generator.validator import ValidationError


class TestStrength(unittest.TestCase):
    """Tests for documented password strength estimation."""

    def test_strength_levels_progression(self) -> None:
        weak = evaluate_strength(PasswordOptions(length=6, use_uppercase=False, use_digits=False, use_special=False))
        medium = evaluate_strength(PasswordOptions(length=10, use_uppercase=False, use_special=False))
        strong = evaluate_strength(PasswordOptions(length=12))
        very_strong = evaluate_strength(PasswordOptions(length=20))

        self.assertEqual(weak.level, "Faible")
        self.assertEqual(medium.level, "Moyen")
        self.assertEqual(strong.level, "Fort")
        self.assertEqual(very_strong.level, "Très fort")

    def test_large_single_category_space_not_artificially_penalized(self) -> None:
        assessment = evaluate_strength(
            PasswordOptions(
                length=32,
                use_lowercase=True,
                use_uppercase=False,
                use_digits=False,
                use_special=False,
            )
        )
        self.assertEqual(assessment.level, "Très fort")
        self.assertGreater(assessment.estimated_bits, 80.0)

    def test_assessment_includes_methodology_and_limitations(self) -> None:
        assessment = evaluate_strength(PasswordOptions(length=16))
        self.assertTrue(assessment.methodology)
        self.assertTrue(assessment.limitations)
        self.assertIn("L * log2(N)", assessment.limitations)

    def test_invalid_options_rejected(self) -> None:
        with self.assertRaises(ValidationError):
            evaluate_strength(PasswordOptions(length=True))  # type: ignore[arg-type]


if __name__ == "__main__":
    unittest.main()
