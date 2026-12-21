"""Unit tests for SQLite DatabaseManager initialization, constraints, and error handling."""

import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.database import (
    DatabaseConnectionError,
    DatabaseLockedError,
    DatabaseManager,
    DuplicateUserError,
    ForeignKeyViolationError,
)


class TestDatabaseManager(unittest.TestCase):
    """Tests for SQLite schema, foreign keys, persistence, and error mapping."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_bmi.db"
        self.db = DatabaseManager(self.db_path)
        self.db.initialize()

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_tables_and_indexes_created(self) -> None:
        with self.db.connection(write=False) as conn:
            tables = {
                row["name"]
                for row in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                ).fetchall()
            }
            indexes = {
                row["name"]
                for row in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='index'"
                ).fetchall()
            }

        self.assertIn("users", tables)
        self.assertIn("bmi_records", tables)
        self.assertIn("idx_bmi_records_user_recorded_at", indexes)

    def test_insert_read_and_persistence_across_reopen(self) -> None:
        with self.db.connection(write=True) as conn:
            conn.execute(
                "INSERT INTO users (name, normalized_name, created_at) VALUES (?, ?, ?)",
                ("Alice", "alice", "2026-01-01T10:00:00+00:00"),
            )

        reopened_db = DatabaseManager(self.db_path)
        with reopened_db.connection(write=False) as conn:
            row = conn.execute(
                "SELECT name, normalized_name FROM users WHERE normalized_name = ?",
                ("alice",),
            ).fetchone()

        self.assertIsNotNone(row)
        self.assertEqual(row["name"], "Alice")

    def test_unique_constraint_raises_duplicate_user_error(self) -> None:
        with self.db.connection(write=True) as conn:
            conn.execute(
                "INSERT INTO users (name, normalized_name, created_at) VALUES (?, ?, ?)",
                ("Bob", "bob", "2026-01-01T10:00:00+00:00"),
            )

        with self.assertRaises(DuplicateUserError):
            with self.db.connection(write=True) as conn:
                conn.execute(
                    "INSERT INTO users (name, normalized_name, created_at) VALUES (?, ?, ?)",
                    ("BOB", "bob", "2026-01-01T10:01:00+00:00"),
                )

    def test_foreign_key_constraint_enforced(self) -> None:
        with self.assertRaises(ForeignKeyViolationError):
            with self.db.connection(write=True) as conn:
                conn.execute(
                    """
                    INSERT INTO bmi_records (
                        user_id, weight_kg, height_m, bmi, category, recorded_at
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (9999, 70.0, 1.75, 22.86, "Normal", "2026-01-01T10:00:00+00:00"),
                )

    def test_locked_database_error_mapped_cleanly(self) -> None:
        with patch(
            "app.database.sqlite3.connect",
            side_effect=sqlite3.OperationalError("database is locked"),
        ):
            with self.assertRaises(DatabaseLockedError):
                with self.db.connection(write=False):
                    pass

    def test_inaccessible_database_error_mapped_cleanly(self) -> None:
        with patch(
            "app.database.sqlite3.connect",
            side_effect=sqlite3.OperationalError("unable to open database file"),
        ):
            with self.assertRaises(DatabaseConnectionError):
                with self.db.connection(write=False):
                    pass


if __name__ == "__main__":
    unittest.main()
