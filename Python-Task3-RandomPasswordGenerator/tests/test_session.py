"""Unit tests for session locking, auto-lock, and conditional clipboard clearing."""

from pathlib import Path
import sys
import tempfile
import tkinter as tk
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.gui import PasswordGeneratorApp
from password_generator.security.key_derivation import ScryptParams
from password_generator.security.session import SessionError, SessionManager, SessionState

FAST_SCRYPT = ScryptParams(n=2**14, r=8, p=1, dklen=32)


class TestSession(unittest.TestCase):
    """Tests for SessionManager and GUI lock / auto-lock / clipboard ownership."""

    def test_session_manager_lifecycle(self) -> None:
        sm = SessionManager(initialized=True)
        self.assertEqual(sm.state, SessionState.LOCKED)
        with self.assertRaises(SessionError):
            sm.get_dek()

        dek = b"\x01" * 32
        sm.unlock(dek)
        self.assertTrue(sm.is_unlocked)
        self.assertEqual(sm.get_dek(), dek)
        sm.record_clipboard_copy("pwd123")

        copied = sm.lock()
        self.assertEqual(copied, "pwd123")
        self.assertEqual(sm.state, SessionState.LOCKED)
        with self.assertRaises(SessionError):
            sm.get_dek()

    def test_generator_inaccessible_before_auth_and_clears_on_manual_lock(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = tk.Tk()
            root.withdraw()
            try:
                app = PasswordGeneratorApp(root, data_dir=Path(tmp), kdf_params=FAST_SCRYPT)
                self.assertIsNone(app._main_frame)
                self.assertEqual(app._session.state, SessionState.UNINITIALIZED)

                # Create master password
                app.setup_pwd_var.set("MasterPass#2026!")
                app.setup_confirm_var.set("MasterPass#2026!")
                app.on_create_master_password()
                self.assertIsNotNone(app._main_frame)
                self.assertTrue(app._session.is_unlocked)

                app.on_generate()
                self.assertTrue(app.output_var.get())
                self.assertEqual(len(app._history), 1)

                app.lock_application()
                self.assertFalse(app._session.is_unlocked)
                self.assertIsNone(app._main_frame)
                self.assertEqual(app.output_var.get(), "")
                self.assertEqual(len(app._history), 0)
            finally:
                if root.winfo_exists():
                    root.destroy()

    def test_conditional_clipboard_clear_only_when_owned(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = tk.Tk()
            root.withdraw()
            try:
                app = PasswordGeneratorApp(root, data_dir=Path(tmp), kdf_params=FAST_SCRYPT)
                app.setup_pwd_var.set("MasterPass#2026!")
                app.setup_confirm_var.set("MasterPass#2026!")
                app.on_create_master_password()
                app.on_generate()
                generated = app._current_password

                with (
                    patch.object(root, "clipboard_clear") as mock_clear,
                    patch.object(root, "clipboard_append"),
                    patch.object(root, "update"),
                ):
                    app.copy_current_password()
                mock_clear.reset_mock()

                # Case 1: Clipboard still holds our password -> cleared on lock
                with (
                    patch.object(root, "clipboard_get", return_value=generated),
                    patch.object(root, "clipboard_clear") as mock_clear_on_lock,
                ):
                    app.lock_application()
                mock_clear_on_lock.assert_called_once()

                # Unlock again and copy, but user overwrote clipboard with external text
                app.unlock_pwd_var.set("MasterPass#2026!")
                app.on_unlock()
                app.on_generate()
                with (
                    patch.object(root, "clipboard_clear"),
                    patch.object(root, "clipboard_append"),
                    patch.object(root, "update"),
                ):
                    app.copy_current_password()

                with (
                    patch.object(root, "clipboard_get", return_value="user-external-text"),
                    patch.object(root, "clipboard_clear") as mock_clear_external,
                ):
                    app.lock_application()
                mock_clear_external.assert_not_called()
            finally:
                if root.winfo_exists():
                    root.destroy()

    def test_auto_lock_timer_schedules_resets_and_locks(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = tk.Tk()
            root.withdraw()
            try:
                app = PasswordGeneratorApp(root, data_dir=Path(tmp), kdf_params=FAST_SCRYPT)
                app.setup_pwd_var.set("MasterPass#2026!")
                app.setup_confirm_var.set("MasterPass#2026!")
                app.on_create_master_password()

                first_id = app._inactivity_after_id
                self.assertIsNotNone(first_id)
                app._on_user_activity()
                second_id = app._inactivity_after_id
                self.assertIsNotNone(second_id)
                self.assertNotEqual(first_id, second_id)

                # Simulate inactivity timeout firing
                app._on_inactivity_timeout()
                self.assertFalse(app._session.is_unlocked)
                self.assertIsNone(app._main_frame)
            finally:
                if root.winfo_exists():
                    root.destroy()


if __name__ == "__main__":
    unittest.main()
