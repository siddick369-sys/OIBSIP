"""Targeted P2C Final Safety Audit tests: SQLite lifecycle, versioning, and rollback."""

import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.backup_service import (
    BackupError,
    BackupValidationError,
    IncompatibleBackupVersionError,
    create_backup,
    inspect_backup,
    restore_backup,
    validate_backup,
)
from app.bmi_calculator import calculate_bmi
from app.database import DatabaseManager
from app.gui import BMICalculatorApp
from app.history_service import HistoryService
from app.user_service import UserService


class TestP2CSafetyAudit(unittest.TestCase):
    """Tests covering Audit A (lifecycle), Audit B (versioning), and Audit C (rollback)."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp_dir.name)
        self.db_path = self.root / "active" / "bmi.db"
        self.db = DatabaseManager(self.db_path)
        self.db.initialize()
        self.users = UserService(self.db)
        self.history = HistoryService(self.db)

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    # ------------------------------------------------------------------
    # Audit A: SQLite Connection Lifecycle
    # ------------------------------------------------------------------
    def test_audit_a_wal_connection_restore_reconnect_cycle(self) -> None:
        # Prepare active DB in WAL mode with Alice
        with self.db.connection(write=True) as conn:
            conn.execute("PRAGMA journal_mode=WAL;")
        alice = self.users.create_user("Alice")
        self.history.record_measurement(alice.id, calculate_bmi(65.0, 1.70))

        # Prepare backup DB with Bob
        ext_db = DatabaseManager(self.root / "ext.db")
        ext_db.initialize()
        bob = UserService(ext_db).create_user("Bob")
        HistoryService(ext_db).record_measurement(bob.id, calculate_bmi(92.0, 1.80))
        backup_path = self.root / "bob_wal.sqlite"
        create_backup(ext_db, backup_path)

        # Restore into active WAL DB, then reconnect and read
        res = restore_backup(self.db, backup_path, confirmed=True)
        self.assertEqual(res.profile_count, 1)
        self.assertEqual(res.record_count, 1)

        loaded_users = self.users.list_users()
        self.assertEqual([u.name for u in loaded_users], ["Bob"])
        bob_records = self.history.get_user_history(loaded_users[0].id)
        self.assertEqual(len(bob_records), 1)
        self.assertAlmostEqual(bob_records[0].bmi, 28.40, places=2)

    def test_audit_a_gui_clears_cached_ui_state_after_restore(self) -> None:
        ext_db = DatabaseManager(self.root / "ext_gui.db")
        ext_db.initialize()
        bob = UserService(ext_db).create_user("Bob")
        HistoryService(ext_db).record_measurement(bob.id, calculate_bmi(95.0, 1.75))
        backup_path = self.root / "bob_gui.sqlite"
        create_backup(ext_db, backup_path)

        app = BMICalculatorApp(self.db)
        app.withdraw()
        try:
            app.new_user_var.set("Alice")
            app._on_add_profile()
            app.weight_var.set("60.0")
            app.height_var.set("1.70")
            app._on_calculate()
            self.assertEqual(app.bmi_value_label.cget("text"), "20.76")

            with (
                patch("app.gui.filedialog.askopenfilename", return_value=str(backup_path)),
                patch("app.gui.messagebox.askyesno", return_value=True),
                patch("app.gui.messagebox.showinfo"),
            ):
                app.restore_btn.invoke()

            # Verify no stale Alice data in profiles, result, KPIs, history, or chart
            self.assertEqual([u.name for u in app.users], ["Bob"])
            self.assertEqual(app.active_user.name, "Bob")
            self.assertIsNone(app.last_result)
            self.assertEqual(app.bmi_value_label.cget("text"), "--")
            self.assertEqual(app.kpi_labels["count"].cget("text"), "1")
            self.assertIn("31.02", app.kpi_labels["current_bmi"].cget("text"))
            self.assertEqual(len(app.history_tree.get_children()), 1)
            self.assertIn("Bob", app.current_figure.axes[0].get_title())
        finally:
            if not app._is_closing:
                app._on_close()

    # ------------------------------------------------------------------
    # Audit B: SQLite Versioning & Schema Compatibility
    # ------------------------------------------------------------------
    def test_audit_b_version_0_1_future_missing_col_and_extra_table(self) -> None:
        alice = self.users.create_user("Alice")
        self.history.record_measurement(alice.id, calculate_bmi(68.0, 1.75))

        # 1. user_version = 1 accepted
        v1_backup = self.root / "v1.sqlite"
        create_backup(self.db, v1_backup)
        meta_v1 = inspect_backup(v1_backup)
        self.assertEqual(meta_v1.schema_version, 1)

        # 2. user_version = 0 (legacy pre-P2C DB with matching schema) accepted
        v0_backup = self.root / "v0.sqlite"
        create_backup(self.db, v0_backup)
        c = sqlite3.connect(v0_backup)
        c.execute("PRAGMA user_version = 0;")
        c.commit()
        c.close()
        meta_v0 = inspect_backup(v0_backup)
        self.assertEqual(meta_v0.schema_version, 0)

        # 3. user_version > 1 rejected without modifying active DB
        v99_backup = self.root / "v99.sqlite"
        create_backup(self.db, v99_backup)
        c = sqlite3.connect(v99_backup)
        c.execute("PRAGMA user_version = 2;")
        c.commit()
        c.close()
        with self.assertRaises(IncompatibleBackupVersionError):
            restore_backup(self.db, v99_backup, confirmed=True)
        self.assertEqual([u.name for u in self.users.list_users()], ["Alice"])

        # 4. Compatible version (1) but missing required column rejected
        missing_col_db = self.root / "missing_col.sqlite"
        c = sqlite3.connect(missing_col_db)
        c.execute("PRAGMA user_version = 1;")
        c.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, normalized_name TEXT)")
        c.execute(
            "CREATE TABLE bmi_records (id INTEGER PRIMARY KEY, user_id INTEGER, "
            "weight_kg REAL, height_m REAL, bmi REAL, category TEXT, recorded_at TEXT)"
        )
        c.commit()
        c.close()
        with self.assertRaises(BackupValidationError):
            validate_backup(missing_col_db)

        # 5. Unexpected extra table with valid required schema is accepted (non-destructive)
        extra_tbl_backup = self.root / "extra_table.sqlite"
        create_backup(self.db, extra_tbl_backup)
        c = sqlite3.connect(extra_tbl_backup)
        c.execute("CREATE TABLE extra_notes (id INTEGER PRIMARY KEY, note TEXT);")
        c.commit()
        c.close()
        meta_extra = validate_backup(extra_tbl_backup)
        self.assertEqual(meta_extra.profile_count, 1)

    # ------------------------------------------------------------------
    # Audit C: Rollback & Restore Safety
    # ------------------------------------------------------------------
    def _create_alice_and_bob_backup(self) -> Path:
        alice = self.users.create_user("Alice")
        self.history.record_measurement(alice.id, calculate_bmi(65.0, 1.70))

        ext_db = DatabaseManager(self.root / "ext_rb.db")
        ext_db.initialize()
        bob = UserService(ext_db).create_user("Bob")
        HistoryService(ext_db).record_measurement(bob.id, calculate_bmi(90.0, 1.80))
        bkp = self.root / "bob_rb.sqlite"
        create_backup(ext_db, bkp)
        return bkp

    def test_audit_c_failure_during_safety_backup_preserves_active_db(self) -> None:
        bkp = self._create_alice_and_bob_backup()
        safety_dir = self.root / "safety_1"

        with patch("app.backup_service._sqlite_online_backup", side_effect=BackupError("Safety backup I/O error")):
            with self.assertRaises(BackupError):
                restore_backup(self.db, bkp, confirmed=True, safety_backup_dir=safety_dir)

        self.assertEqual([u.name for u in self.users.list_users()], ["Alice"])
        self.assertEqual(list(safety_dir.glob("PreRestore_Safety_*.sqlite")), [])

    def test_audit_c_failure_during_staging_preserves_active_and_safety_backup(self) -> None:
        bkp = self._create_alice_and_bob_backup()
        safety_dir = self.root / "safety_2"

        from app.backup_service import _sqlite_online_backup as real_online_backup

        calls = {"n": 0}

        def fail_second_call(src_conn, dest_path):
            calls["n"] += 1
            if calls["n"] == 2:
                raise BackupError("Staging copy failed")
            return real_online_backup(src_conn, dest_path)

        with patch("app.backup_service._sqlite_online_backup", side_effect=fail_second_call):
            with self.assertRaises(BackupError):
                restore_backup(self.db, bkp, confirmed=True, safety_backup_dir=safety_dir)

        self.assertEqual([u.name for u in self.users.list_users()], ["Alice"])
        self.assertEqual(len(list(safety_dir.glob("PreRestore_Safety_*.sqlite"))), 1)
        self.assertEqual(list(self.db_path.parent.glob(".restore_staging_*")), [])

    def test_audit_c_failure_during_rollback_reports_safety_backup_path(self) -> None:
        bkp = self._create_alice_and_bob_backup()
        safety_dir = self.root / "safety_3"

        with patch("app.backup_service.os.replace", side_effect=OSError("Disk locked during swap")):
            with self.assertRaises(BackupError) as ctx:
                restore_backup(self.db, bkp, confirmed=True, safety_backup_dir=safety_dir)

        msg = str(ctx.exception)
        self.assertIn("automatic rollback also failed", msg)
        self.assertIn("Safety backup is preserved at", msg)
        self.assertEqual(len(list(safety_dir.glob("PreRestore_Safety_*.sqlite"))), 1)
        # Since os.replace failed before overwriting active_db, active DB is still Alice and reopenable
        self.assertEqual([u.name for u in self.users.list_users()], ["Alice"])


if __name__ == "__main__":
    unittest.main()
