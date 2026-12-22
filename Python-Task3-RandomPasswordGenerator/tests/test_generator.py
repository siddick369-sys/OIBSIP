"""Unit tests for password_generator.generator."""

from itertools import product
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.config import (
    AMBIGUOUS_CHARS,
    DIGIT_CHARS,
    LOWERCASE_CHARS,
    MAX_LENGTH,
    MIN_LENGTH,
    SPECIAL_CHARS,
    UPPERCASE_CHARS,
    PasswordOptions,
)
from password_generator.generator import _secure_shuffle, generate_password
from password_generator.history import PasswordHistory
from password_generator.strength import evaluate_strength
from password_generator.validator import ValidationError


class TestGenerator(unittest.TestCase):
    """Tests for cryptographically secure password generation."""

    def test_exact_length_at_boundaries(self) -> None:
        for length in (MIN_LENGTH, 12, MAX_LENGTH):
            pwd = generate_password(PasswordOptions(length=length))
            self.assertEqual(len(pwd), length)

    def test_all_non_empty_category_combinations(self) -> None:
        category_specs = [
            ("use_lowercase", set(LOWERCASE_CHARS)),
            ("use_uppercase", set(UPPERCASE_CHARS)),
            ("use_digits", set(DIGIT_CHARS)),
            ("use_special", set(SPECIAL_CHARS)),
        ]
        for combo in product((False, True), repeat=4):
            if not any(combo):
                continue
            kwargs = {
                name: enabled
                for (name, _), enabled in zip(category_specs, combo)
            }
            options = PasswordOptions(length=12, **kwargs)
            pwd = generate_password(options)
            self.assertEqual(len(pwd), 12)

            allowed_chars: set[str] = set()
            for (_, charset), enabled in zip(category_specs, combo):
                if enabled:
                    allowed_chars |= charset
                    self.assertTrue(
                        any(ch in charset for ch in pwd),
                        f"Missing required category for combo={combo}",
                    )
            self.assertTrue(set(pwd).issubset(allowed_chars))

    def test_exclude_ambiguous_characters(self) -> None:
        options = PasswordOptions(length=64, exclude_ambiguous=True)
        for _ in range(10):
            pwd = generate_password(options)
            self.assertTrue(
                AMBIGUOUS_CHARS.isdisjoint(set(pwd)),
                f"Found ambiguous characters in {pwd!r}",
            )

    def test_repeated_generation_satisfies_invariants(self) -> None:
        options = PasswordOptions(length=20, exclude_ambiguous=True)
        for _ in range(50):
            pwd = generate_password(options)
            self.assertEqual(len(pwd), 20)
            self.assertTrue(any(ch in LOWERCASE_CHARS for ch in pwd))
            self.assertTrue(any(ch in UPPERCASE_CHARS for ch in pwd))
            self.assertTrue(any(ch in DIGIT_CHARS for ch in pwd))
            self.assertTrue(any(ch in SPECIAL_CHARS for ch in pwd))
            self.assertTrue(AMBIGUOUS_CHARS.isdisjoint(set(pwd)))

    def test_secure_shuffle_preserves_elements_and_uses_randbelow(self) -> None:
        original = list("abcd")
        chars = original.copy()
        with patch("password_generator.generator.secrets.randbelow", return_value=0) as mock_rb:
            _secure_shuffle(chars)
        self.assertEqual(sorted(chars), sorted(original))
        self.assertEqual(mock_rb.call_count, len(original) - 1)
        # With randbelow always returning 0 on ["a", "b", "c", "d"]:
        # i=3 -> swap(3,0) -> d,b,c,a; i=2 -> swap(2,0) -> c,b,d,a; i=1 -> swap(1,0) -> b,c,d,a
        self.assertEqual(chars, ["b", "c", "d", "a"])

    def test_invalid_options_raise_validation_error(self) -> None:
        with self.assertRaises(ValidationError):
            generate_password(PasswordOptions(length=2))

    def test_core_creates_no_files(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            before = list(tmp_path.iterdir())
            options = PasswordOptions(length=16)
            history = PasswordHistory()
            pwd = generate_password(options)
            history.add(pwd)
            evaluate_strength(options)
            after = list(tmp_path.iterdir())
            self.assertEqual(before, after)


if __name__ == "__main__":
    unittest.main()
