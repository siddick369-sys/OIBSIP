"""Unit tests for UserService profile creation, normalization, and lookup."""

import tempfile
import unittest
from pathlib import Path

from app.database import DatabaseManager, DuplicateUserError
from app.user_service import UserService, UserValidationError


class TestUserService(unittest.TestCase):
    """Tests for multi-user profile management."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_users.db"
        self.db = DatabaseManager(self.db_path)
        self.db.initialize()
        self.service = UserService(self.db)

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_create_and_list_users_with_unicode_and_whitespace(self) -> None:
        user_a = self.service.create_user("  Élise   Dupont  ")
        user_b = self.service.create_user("Amélie")

        self.assertEqual(user_a.name, "Élise Dupont")
        self.assertEqual(user_b.name, "Amélie")

        users = self.service.list_users()
        self.assertEqual(len(users), 2)
        self.assertEqual({u.name for u in users}, {"Élise Dupont", "Amélie"})

    def test_empty_or_whitespace_name_rejected(self) -> None:
        with self.assertRaises(UserValidationError):
            self.service.create_user("")
        with self.assertRaises(UserValidationError):
            self.service.create_user("    ")

    def test_duplicate_username_rejected_case_and_space_insensitive(self) -> None:
        self.service.create_user("Alice Martin")
        with self.assertRaises(DuplicateUserError):
            self.service.create_user("  alice   martin ")

    def test_nonexistent_user_returns_none(self) -> None:
        self.assertIsNone(self.service.get_user_by_id(42))
        self.assertIsNone(self.service.get_user_by_name("Nobody"))


if __name__ == "__main__":
    unittest.main()
