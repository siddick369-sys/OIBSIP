"""GUI tests for Data Management (Backup Data and Restore Data) workflows."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.backup_service import BackupError, create_backup
from app.bmi_calculator import calculate_bmi
from app.database import DatabaseManager
from app.gui import BMICalculatorApp
from app.history_service import HistoryService
from app.user_service import UserService


class TestPhase2CGUIDataManagement(unittest.TestCase):
    """Tests for Backup Data and Restore Data buttons, confirmations, and UI refresh."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp_dir.name)
        self.db_path = self.root / "test_p2c_gui.db"
        self.db = DatabaseManager(self.db_path)
        self.app = BMICalculatorApp(self.db)
        self.app.withdraw()

    def tearDown(self) -> None:
        if not self.app._is_closing:
            self.app._on_close()
        self.tmp_dir.cleanup()

    def test_backup_warns_when_empty_and_succeeds_when_populated(self) -> None:
        with (
            patch("app.gui.messagebox.showwarning") as mock_warn,
            patch("app.gui.filedialog.asksaveasfilename") as mock_dlg,
        ):
            self.app.backup_btn.invoke()
            mock_warn.assert_called_once()
            mock_dlg.assert_not_called()

        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        self.app.weight_var.set("68.5")
        self.app.height_var.set("1.75")
        self.app._on_calculate()

        # Cancel backup dialog
        with (
            patch("app.gui.filedialog.asksaveasfilename", return_value=""),
            patch("app.gui.messagebox.showinfo") as mock_info,
        ):
            self.app.backup_btn.invoke()
            mock_info.assert_not_called()

        # Complete backup
        out_file = self.root / "ui_backup.sqlite"
        with (
            patch("app.gui.filedialog.asksaveasfilename", return_value=str(out_file)),
            patch("app.gui.messagebox.showinfo") as mock_info,
        ):
            self.app.backup_btn.invoke()
            self.assertTrue(out_file.exists())
            mock_info.assert_called_once()

    def test_restore_handles_invalid_declined_and_confirmed_flows(self) -> None:
        # Prepare external backup containing Bob with 1 measurement
        ext_db_path = self.root / "external.db"
        ext_db = DatabaseManager(ext_db_path)
        ext_db.initialize()
        ext_users = UserService(ext_db)
        ext_hist = HistoryService(ext_db)
        bob = ext_users.create_user("Bob")
        ext_hist.record_measurement(bob.id, calculate_bmi(95.0, 1.75))
        backup_file = self.root / "bob_backup.sqlite"
        create_backup(ext_db, backup_file)

        # Current app has Alice
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()

        # 1. Invalid backup file rejected
        bad_file = self.root / "bad.sqlite"
        bad_file.write_text("corrupt", encoding="utf-8")
        with (
            patch("app.gui.filedialog.askopenfilename", return_value=str(bad_file)),
            patch("app.gui.messagebox.showerror") as mock_err,
        ):
            self.app.restore_btn.invoke()
            mock_err.assert_called_once()
        self.assertEqual([u.name for u in self.app.users], ["Alice"])

        # 2. User declines confirmation -> active DB unchanged
        with (
            patch("app.gui.filedialog.askopenfilename", return_value=str(backup_file)),
            patch("app.gui.messagebox.askyesno", return_value=False) as mock_confirm,
        ):
            self.app.restore_btn.invoke()
            mock_confirm.assert_called_once()
        self.assertEqual([u.name for u in self.app.users], ["Alice"])

        # 3. User confirms restore -> active DB replaced and UI refreshed to Bob
        with (
            patch("app.gui.filedialog.askopenfilename", return_value=str(backup_file)),
            patch("app.gui.messagebox.askyesno", return_value=True),
            patch("app.gui.messagebox.showinfo") as mock_info,
        ):
            self.app.restore_btn.invoke()
            mock_info.assert_called_once()

        self.assertEqual([u.name for u in self.app.users], ["Bob"])
        self.assertEqual(self.app.active_user.name, "Bob")
        self.assertEqual(len(self.app.history_tree.get_children()), 1)
        self.assertEqual(self.app.kpi_labels["count"].cget("text"), "1")

    def test_backup_error_shows_message_without_closing(self) -> None:
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        with (
            patch("app.gui.filedialog.asksaveasfilename", return_value=str(self.root / "fail.sqlite")),
            patch("app.gui.create_backup", side_effect=BackupError("Disk full")),
            patch("app.gui.messagebox.showerror") as mock_err,
        ):
            self.app.backup_btn.invoke()
            mock_err.assert_called_once()
            self.assertFalse(self.app._is_closing)


if __name__ == "__main__":
    unittest.main()
