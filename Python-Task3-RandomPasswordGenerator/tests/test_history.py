"""Unit tests for password_generator.history."""

from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.config import HISTORY_MAX_SIZE
from password_generator.history import PasswordHistory


class TestHistory(unittest.TestCase):
    """Tests for bounded in-memory password history."""

    def test_history_bounded_to_five_and_preserves_order(self) -> None:
        history = PasswordHistory()
        for idx in range(7):
            history.add(f"pwd-{idx}")

        self.assertEqual(len(history), HISTORY_MAX_SIZE)
        self.assertEqual(history.items(), ("pwd-2", "pwd-3", "pwd-4", "pwd-5", "pwd-6"))

    def test_items_returns_immutable_tuple(self) -> None:
        history = PasswordHistory()
        history.add("secret-1")
        snapshot = history.items()
        self.assertIsInstance(snapshot, tuple)
        self.assertEqual(snapshot, ("secret-1",))

    def test_clear_empties_history(self) -> None:
        history = PasswordHistory()
        history.add("secret-1")
        history.add("secret-2")
        history.clear()
        self.assertEqual(len(history), 0)
        self.assertEqual(history.items(), ())

    def test_rejects_empty_or_non_string_password(self) -> None:
        history = PasswordHistory()
        with self.assertRaises(ValueError):
            history.add("")
        with self.assertRaises(ValueError):
            history.add(123)  # type: ignore[arg-type]


if __name__ == "__main__":
    unittest.main()
