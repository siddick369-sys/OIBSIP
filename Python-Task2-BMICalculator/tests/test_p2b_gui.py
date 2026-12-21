"""GUI tests for CSV and PDF export buttons, dialogs, cancellation, and errors."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.database import DatabaseManager
from app.export_service import ExportError
from app.gui import BMICalculatorApp


class TestPhase2BGUIExport(unittest.TestCase):
    """Tests for Export CSV and Export PDF UI workflows."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp_dir.name)
        self.db_path = self.root / "test_p2b_gui.db"
        self.db = DatabaseManager(self.db_path)
        self.app = BMICalculatorApp(self.db)
        self.app.withdraw()

    def tearDown(self) -> None:
        if not self.app._is_closing:
            self.app._on_close()
        self.tmp_dir.cleanup()

    def test_export_blocked_without_profile_or_history(self) -> None:
        with (
            patch("app.gui.messagebox.showwarning") as mock_warn,
            patch("app.gui.filedialog.asksaveasfilename") as mock_dialog,
        ):
            self.app._on_export_csv()
            self.app._on_export_pdf()
            self.assertEqual(mock_warn.call_count, 2)
            mock_dialog.assert_not_called()

        # Create profile with 0 measurements
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        with (
            patch("app.gui.messagebox.showwarning") as mock_warn,
            patch("app.gui.filedialog.asksaveasfilename") as mock_dialog,
        ):
            self.app._on_export_csv()
            self.assertEqual(mock_warn.call_count, 1)
            mock_dialog.assert_not_called()

    def test_export_cancel_does_not_write_or_error(self) -> None:
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        self.app.weight_var.set("68.5")
        self.app.height_var.set("1.75")
        self.app._on_calculate()

        with (
            patch("app.gui.filedialog.asksaveasfilename", return_value="") as mock_dialog,
            patch("app.gui.messagebox.showinfo") as mock_info,
            patch("app.gui.messagebox.showerror") as mock_err,
        ):
            self.app._on_export_csv()
            self.app._on_export_pdf()
            self.assertEqual(mock_dialog.call_count, 2)
            mock_info.assert_not_called()
            mock_err.assert_not_called()

    def test_export_csv_and_pdf_success(self) -> None:
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        self.app.weight_var.set("68.5")
        self.app.height_var.set("1.75")
        self.app._on_calculate()

        csv_out = self.root / "ui_alice.csv"
        pdf_out = self.root / "ui_alice.pdf"

        with (
            patch("app.gui.filedialog.asksaveasfilename", return_value=str(csv_out)),
            patch("app.gui.messagebox.showinfo") as mock_info,
        ):
            self.app.export_csv_btn.invoke()
            self.assertTrue(csv_out.exists())
            mock_info.assert_called_once()

        with (
            patch("app.gui.filedialog.asksaveasfilename", return_value=str(pdf_out)),
            patch("app.gui.messagebox.showinfo") as mock_info,
        ):
            self.app.export_pdf_btn.invoke()
            self.assertTrue(pdf_out.exists())
            self.assertTrue(pdf_out.read_bytes().startswith(b"%PDF-"))
            mock_info.assert_called_once()

    def test_export_permission_error_shows_error_without_closing(self) -> None:
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        self.app.weight_var.set("68.5")
        self.app.height_var.set("1.75")
        self.app._on_calculate()

        with (
            patch("app.gui.filedialog.asksaveasfilename", return_value=str(self.root / "fail.csv")),
            patch("app.gui.export_profile_csv", side_effect=ExportError("Permission denied")),
            patch("app.gui.messagebox.showerror") as mock_err,
        ):
            self.app._on_export_csv()
            mock_err.assert_called_once()
            self.assertFalse(self.app._is_closing)


if __name__ == "__main__":
    unittest.main()
