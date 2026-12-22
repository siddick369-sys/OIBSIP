"""Unit tests for password_generator.validator."""

from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.config import MAX_LENGTH, MIN_LENGTH, PasswordOptions
from password_generator.validator import (
    ValidationError,
    build_character_pools,
    validate_options,
    validate_pools,
)


class TestValidator(unittest.TestCase):
    """Tests for option and pool validation."""

    def test_valid_boundary_lengths(self) -> None:
        for length in (MIN_LENGTH, MAX_LENGTH):
            options = PasswordOptions(length=length)
            pools = validate_options(options)
            self.assertEqual(len(pools), 4)

    def test_invalid_lengths_out_of_bounds(self) -> None:
        for bad_length in (MIN_LENGTH - 1, MAX_LENGTH + 1, 0, -5):
            options = PasswordOptions(length=bad_length)
            with self.assertRaises(ValidationError):
                validate_options(options)

    def test_rejects_boolean_as_length(self) -> None:
        for bool_length in (True, False):
            options = PasswordOptions(length=bool_length)  # type: ignore[arg-type]
            with self.assertRaises(ValidationError):
                validate_options(options)

    def test_rejects_non_integer_length(self) -> None:
        for bad_length in ("16", 16.5, None):
            options = PasswordOptions(length=bad_length)  # type: ignore[arg-type]
            with self.assertRaises(ValidationError):
                validate_options(options)

    def test_rejects_no_category_selected(self) -> None:
        options = PasswordOptions(
            length=12,
            use_lowercase=False,
            use_uppercase=False,
            use_digits=False,
            use_special=False,
        )
        with self.assertRaises(ValidationError):
            validate_options(options)

    def test_rejects_length_smaller_than_active_categories(self) -> None:
        # 4 categories active, length 3 < MIN_LENGTH (4), also test 4 categories with MIN_LENGTH=4 vs 3
        pools = build_character_pools(PasswordOptions(length=4))
        # Using MIN_LENGTH (4) with 4 pools is valid, but if we had 5 pools or test validate_pools:
        with self.assertRaises(ValidationError):
            validate_pools({"a": "abc", "b": "def", "c": "ghi", "d": "jkl", "e": "mno"}, 4)

    def test_rejects_empty_pool_after_filtering(self) -> None:
        with self.assertRaises(ValidationError):
            validate_pools({"lowercase": "abc", "digits": ""}, 8)


if __name__ == "__main__":
    unittest.main()
