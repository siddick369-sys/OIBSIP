"""Unit and integration tests for portable SQLite backup, validation, restore, and cross-device transfer."""

import shutil
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.backup_service import (
    BackupError,
    BackupValidationError,
    EmptyDatabaseBackupError,
    IncompatibleBackupVersionError,
    RestoreAbortedError,
    compute_file_sha256,
    create_backup,
    default_backup_filename,
    inspect_backup,
    restore_backup,
    validate_backup,
)
from app.bmi_calculator import calculate_bmi
from app.database import DatabaseManager
from app.history_service import HistoryService
from app.user_service import UserService


class TestBackupService(unittest.TestCase):
    """Tests covering backup creation, validation, atomic restore, and device transfer."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp_dir.name)
        self.db_path = self.root / "app_data" / "bmi.db"
        self.db = DatabaseManager(self.db_path)
        self.db.initialize()
        self.users = UserService(self.db)
        self.history = HistoryService(self.db)

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_default_backup_filename_format(self) -> None:
        name = default_backup_filename()
        self.assertTrue(name.startswith("BMI_Calculator_Backup_"))
        self.assertTrue(name.endswith(".sqlite"))

    def test_empty_database_backup_rejected_unless_allowed(self) -> None:
        with self.assertRaises(EmptyDatabaseBackupError):
            create_backup(self.db, self.root / "empty.sqlite")

        res = create_backup(self.db, self.root / "empty_ok.sqlite", allow_empty=True)
        self.assertEqual(res.profile_count, 0)
        self.assertEqual(res.record_count, 0)

    def test_backup_preserves_ids_relations_sha256_and_supports_wal(self) -> None:
        # Enable WAL mode on source DB to verify Connection.backup() handles WAL safely
        with self.db.connection(write=True) as conn:
            conn.execute("PRAGMA journal_mode=WAL;")

        alice = self.users.create_user("Alice")
        bob = self.users.create_user("Bob")
        for i in range(50):
            self.history.record_measurement(
                alice.id,
                calculate_bmi(65.0 + (i % 4), 1.70),
                recorded_at=f"2026-11-{(i % 28) + 1:02d}T10:{i % 60:02d}:00+00:00",
            )
        self.history.record_measurement(bob.id, calculate_bmi(92.0, 1.80))

        src_sha_before = compute_file_sha256(self.db_path)
        backup_path = self.root / default_backup_filename()
        res = create_backup(self.db, backup_path)

        self.assertEqual(res.profile_count, 2)
        self.assertEqual(res.record_count, 51)
        self.assertEqual(res.sha256, compute_file_sha256(backup_path))
        self.assertEqual(compute_file_sha256(self.db_path), src_sha_before)

        # Silent overwrite prevented by default
        with self.assertRaises(BackupError):
            create_backup(self.db, backup_path)

    def test_validation_rejects_invalid_corrupt_missing_and_future_versions(self) -> None:
        # 1. Missing file
        with self.assertRaises(BackupValidationError):
            validate_backup(self.root / "missing.sqlite")

        # 2. Empty file
        empty_file = self.root / "zero.sqlite"
        empty_file.write_bytes(b"")
        with self.assertRaises(BackupValidationError):
            validate_backup(empty_file)

        # 3. Text file renamed to .sqlite
        txt_file = self.root / "fake.sqlite"
        txt_file.write_text("not a sqlite database", encoding="utf-8")
        with self.assertRaises(BackupValidationError):
            validate_backup(txt_file)

        # 4. Missing required table
        no_table_db = self.root / "no_table.sqlite"
        c = sqlite3.connect(no_table_db)
        c.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, normalized_name TEXT, created_at TEXT)")
        c.commit()
        c.close()
        with self.assertRaises(BackupValidationError):
            validate_backup(no_table_db)

        # 5. Future incompatible schema version
        alice = self.users.create_user("Alice")
        self.history.record_measurement(alice.id, calculate_bmi(68.0, 1.75))
        future_db = self.root / "future.sqlite"
        create_backup(self.db, future_db)
        c = sqlite3.connect(future_db)
        c.execute("PRAGMA user_version = 99;")
        c.commit()
        c.close()
        with self.assertRaises(IncompatibleBackupVersionError):
            inspect_backup(future_db)

        # 6. Foreign key violation (orphaned record)
        fk_bad_db = self.root / "fk_bad.sqlite"
        create_backup(self.db, fk_bad_db)
        c = sqlite3.connect(fk_bad_db)
        c.execute("PRAGMA foreign_keys = OFF;")
        c.execute(
            "INSERT INTO bmi_records (user_id, weight_kg, height_m, bmi, category, recorded_at) "
            "VALUES (999, 70.0, 1.75, 22.86, 'Normal', '2026-12-20T10:00:00+00:00')"
        )
        c.commit()
        c.close()
        with self.assertRaises(BackupValidationError):
            validate_backup(fk_bad_db)

        # 7. Corrupted SQLite file bytes
        corrupt_db = self.root / "corrupt.sqlite"
        create_backup(self.db, corrupt_db)
        raw = bytearray(corrupt_db.read_bytes())
        raw[-200:] = b"\x00" * 200
        corrupt_db.write_bytes(bytes(raw))
        with self.assertRaises(BackupValidationError):
            validate_backup(corrupt_db)

    def test_restore_requires_confirmation_and_preserves_original_on_failure(self) -> None:
        alice = self.users.create_user("Alice")
        self.history.record_measurement(alice.id, calculate_bmi(68.0, 1.75))
        backup_path = self.root / "alice.sqlite"
        create_backup(self.db, backup_path)

        # Add Bob to active DB after backup
        bob = self.users.create_user("Bob")
        self.history.record_measurement(bob.id, calculate_bmi(90.0, 1.80))

        # Unconfirmed restore rejected
        with self.assertRaises(RestoreAbortedError):
            restore_backup(self.db, backup_path, confirmed=False)
        self.assertEqual(len(self.users.list_users()), 2)

        # Simulated failure during os.replace preserves original DB (Alice + Bob)
        with patch("app.backup_service.os.replace", side_effect=OSError("Simulated disk error")):
            with self.assertRaises(BackupError):
                restore_backup(self.db, backup_path, confirmed=True)
        self.assertEqual(len(self.users.list_users()), 2)

        # Valid confirmed restore replaces active DB with Alice-only backup and creates safety backup
        res = restore_backup(self.db, backup_path, confirmed=True)
        self.assertIsNotNone(res.safety_backup_path)
        self.assertTrue(res.safety_backup_path.exists())
        self.assertEqual(len(self.users.list_users()), 1)
        self.assertEqual(self.users.list_users()[0].name, "Alice")

    def test_cross_device_transfer_simulation_device_a_to_device_b(self) -> None:
        device_a = self.root / "device_a"
        device_b = self.root / "device_b"
        device_a.mkdir()
        device_b.mkdir()

        db_a = DatabaseManager(device_a / "old_pc_data" / "bmi_calculator.db")
        db_a.initialize()
        users_a = UserService(db_a)
        hist_a = HistoryService(db_a)

        u1 = users_a.create_user("Claire")
        u2 = users_a.create_user("David")
        hist_a.record_measurement(u1.id, calculate_bmi(62.0, 1.68), recorded_at="2026-10-01T08:00:00+00:00")
        hist_a.record_measurement(u2.id, calculate_bmi(85.0, 1.82), recorded_at="2026-11-15T09:30:00+00:00")

        backup_on_a = device_a / default_backup_filename()
        create_backup(db_a, backup_on_a)

        # Transfer backup to device_b and completely remove device_a
        transferred_backup = device_b / backup_on_a.name
        shutil.copy2(backup_on_a, transferred_backup)
        shutil.rmtree(device_a)
        self.assertFalse(device_a.exists())

        # Restore into brand-new device_b database
        db_b = DatabaseManager(device_b / "new_pc_data" / "bmi_calculator.db")
        db_b.initialize()
        res = restore_backup(db_b, transferred_backup, confirmed=True)
        self.assertEqual(res.profile_count, 2)
        self.assertEqual(res.record_count, 2)

        users_b = UserService(db_b)
        hist_b = HistoryService(db_b)
        loaded_users = users_b.list_users()
        self.assertEqual([(u.id, u.name) for u in loaded_users], [(u1.id, "Claire"), (u2.id, "David")])
        claire_rec = hist_b.get_user_history(u1.id)[0]
        self.assertEqual(claire_rec.bmi, 21.97)
        self.assertEqual(claire_rec.recorded_at, "2026-10-01T08:00:00+00:00")


if __name__ == "__main__":
    unittest.main()
