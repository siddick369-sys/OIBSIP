"""Unit tests for password_generator.gui."""

from pathlib import Path
import sys
import tempfile
import tkinter as tk
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.config import HISTORY_MAX_SIZE
from password_generator.gui import PasswordGeneratorApp
from password_generator.security.key_derivation import ScryptParams

FAST_SCRYPT = ScryptParams(n=2**14, r=8, p=1, dklen=32)


class TestGUI(unittest.TestCase):
    """Tests for the Tkinter PasswordGeneratorApp (with unlocked session)."""

    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.root = tk.Tk()
        self.root.withdraw()
        self.app = PasswordGeneratorApp(
            self.root, data_dir=Path(self._tmpdir.name), kdf_params=FAST_SCRYPT, language="en"
        )
        self.app.setup_pwd_var.set("MasterPass#2026!")
        self.app.setup_confirm_var.set("MasterPass#2026!")
        self.app.on_create_master_password()

    def tearDown(self) -> None:
        try:
            if self.root.winfo_exists():
                self.app.on_close()
        except tk.TclError:
            pass
        self._tmpdir.cleanup()

    def test_app_initializes_with_default_state(self) -> None:
        self.assertEqual(self.app.length_var.get(), "16")
        self.assertEqual(self.app.output_var.get(), "")
        self.assertEqual(len(self.app._history), 0)
        self.assertEqual(self.app.password_entry.cget("show"), "•")

    def test_generate_updates_output_strength_and_history(self) -> None:
        self.app.length_var.set("20")
        self.app.on_generate()

        generated = self.app.output_var.get()
        self.assertEqual(len(generated), 20)
        self.assertEqual(len(self.app._history), 1)
        self.assertIn("Très fort", self.app.strength_level_var.get())
        self.assertIn("estimation", self.app.strength_disclaimer_var.get().lower())

    def test_validation_error_displays_message_and_clears_output(self) -> None:
        self.app.on_generate()
        self.assertTrue(self.app.output_var.get())

        self.app.lowercase_var.set(False)
        self.app.uppercase_var.set(False)
        self.app.digits_var.set(False)
        self.app.special_var.set(False)
        self.app.on_generate()

        self.assertEqual(self.app.output_var.get(), "")
        self.assertIn("At least one character category", self.app.status_var.get())

    def test_toggle_password_visibility(self) -> None:
        self.assertEqual(self.app.password_entry.cget("show"), "•")
        self.app.toggle_password_visibility()
        self.assertEqual(self.app.password_entry.cget("show"), "")
        self.assertEqual(self.app.toggle_btn.cget("text"), "Hide")
        self.app.toggle_password_visibility()
        self.assertEqual(self.app.password_entry.cget("show"), "•")
        self.assertEqual(self.app.toggle_btn.cget("text"), "Show")

    def test_clipboard_copy_success_and_tcl_error(self) -> None:
        self.app.on_generate()
        with (
            patch.object(self.root, "clipboard_clear") as mock_clear,
            patch.object(self.root, "clipboard_append") as mock_append,
            patch.object(self.root, "update") as mock_update,
        ):
            ok = self.app.copy_current_password()

        self.assertTrue(ok)
        mock_clear.assert_called_once()
        mock_append.assert_called_once_with(self.app._current_password)
        mock_update.assert_called_once()
        self.assertIn("Win+V", self.app.status_var.get())

        with patch.object(
            self.root, "clipboard_clear", side_effect=tk.TclError("clipboard busy")
        ):
            failed = self.app.copy_current_password()

        self.assertFalse(failed)
        self.assertIn("Could not access", self.app.status_var.get())

    def test_history_limit_masking_and_clear(self) -> None:
        for _ in range(7):
            self.app.on_generate()

        self.assertEqual(len(self.app._history), HISTORY_MAX_SIZE)
        self.assertEqual(self.app._history_visibility, [False] * HISTORY_MAX_SIZE)

        self.app._toggle_history_entry(0)
        self.assertTrue(self.app._history_visibility[0])

        self.app.clear_history()
        self.assertEqual(len(self.app._history), 0)
        self.assertEqual(self.app._history_visibility, [])

    def test_on_close_clears_sensitive_state_and_destroys_root(self) -> None:
        self.app.on_generate()
        self.assertTrue(self.app._current_password)
        self.assertEqual(len(self.app._history), 1)

        self.app.on_close()
        self.assertEqual(self.app._current_password, "")
        self.assertEqual(len(self.app._history), 0)

    def test_main_screen_is_scrollable(self) -> None:
        self.root.update_idletasks()
        self.assertIsNotNone(self.app._main_canvas)
        self.assertIsNotNone(self.app._main_scrollbar)
        self.assertTrue(self.app._main_canvas.winfo_exists())
        self.assertTrue(self.app._main_scrollbar.winfo_exists())
        scrollregion = self.app._main_canvas.cget("scrollregion")
        self.assertTrue(scrollregion)
        self.app._main_canvas.yview_moveto(0.5)
        self.app._main_canvas.yview_moveto(0.0)


if __name__ == "__main__":
    unittest.main()
