"""Hardening and non-regression tests for P4.1 audit findings."""

from pathlib import Path
import sys
import tempfile
import tkinter as tk
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.gui import PasswordGeneratorApp
from password_generator.security.key_derivation import ScryptParams
from password_generator.security.master_password import (
    AuthenticationError,
    BruteForceProtector,
    change_master_password,
    create_master_password,
)
from password_generator.security.paths import MAX_CONFIG_FILE_BYTES, ensure_secure_dir

FAST_SCRYPT = ScryptParams(n=2**14, r=8, p=1, dklen=32)


class TestHardening(unittest.TestCase):
    """Tests covering MEDIUM-01 and LOW-01..LOW-04 fixes."""

    def test_medium_01_lock_closes_change_master_dialog(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = tk.Tk()
            root.withdraw()
            try:
                app = PasswordGeneratorApp(root, data_dir=Path(tmp), kdf_params=FAST_SCRYPT)
                app.setup_pwd_var.set("MasterPass#2026!")
                app.setup_confirm_var.set("MasterPass#2026!")
                app.on_create_master_password()

                app._open_change_master_dialog()
                dialog = app._change_pwd_dialog
                self.assertIsNotNone(dialog)
                self.assertTrue(dialog.winfo_exists())

                # Auto-lock fires while modal dialog is open
                app._on_inactivity_timeout()
                self.assertIsNone(app._change_pwd_dialog)
                self.assertFalse(dialog.winfo_exists())
                self.assertFalse(app._session.is_unlocked)

                # Unlock again: no stray dialog exists
                app.unlock_pwd_var.set("MasterPass#2026!")
                app.on_unlock()
                self.assertTrue(app._session.is_unlocked)
                self.assertIsNone(app._change_pwd_dialog)
            finally:
                if root.winfo_exists():
                    app.on_close()

    def test_low_01_bounded_config_read_in_change_master_password(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "auth_config.json"

            # Empty file
            cfg_path.write_bytes(b"")
            with self.assertRaises(AuthenticationError):
                change_master_password(
                    cfg_path, "OldMaster#2026", "NewMaster#2026", "NewMaster#2026", params=FAST_SCRYPT
                )

            # Truncated JSON
            cfg_path.write_text('{"version": 1', encoding="utf-8")
            with self.assertRaises(AuthenticationError):
                change_master_password(
                    cfg_path, "OldMaster#2026", "NewMaster#2026", "NewMaster#2026", params=FAST_SCRYPT
                )

            # Oversized file (> MAX_CONFIG_FILE_BYTES)
            cfg_path.write_bytes(b"A" * (MAX_CONFIG_FILE_BYTES + 10))
            with self.assertRaises(AuthenticationError) as ctx:
                change_master_password(
                    cfg_path, "OldMaster#2026", "NewMaster#2026", "NewMaster#2026", params=FAST_SCRYPT
                )
            self.assertNotIn("OldMaster#2026", str(ctx.exception))

            # Valid file succeeds
            create_master_password(
                cfg_path, "OldMaster#2026", "OldMaster#2026", params=FAST_SCRYPT
            )
            dek = change_master_password(
                cfg_path, "OldMaster#2026", "NewMaster#2026", "NewMaster#2026", params=FAST_SCRYPT
            )
            self.assertEqual(len(dek), 32)

    def test_low_02_password_visibility_resets_after_lock(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = tk.Tk()
            root.withdraw()
            try:
                app = PasswordGeneratorApp(root, data_dir=Path(tmp), kdf_params=FAST_SCRYPT)
                app.setup_pwd_var.set("MasterPass#2026!")
                app.setup_confirm_var.set("MasterPass#2026!")
                app.on_create_master_password()

                app.on_generate()
                app.toggle_password_visibility()
                self.assertTrue(app._password_visible)
                self.assertEqual(app.password_entry.cget("show"), "")

                app.lock_application()
                self.assertFalse(app._password_visible)
                self.assertEqual(app.output_var.get(), "")

                app.unlock_pwd_var.set("MasterPass#2026!")
                app.on_unlock()
                self.assertFalse(app._password_visible)
                self.assertEqual(app.password_entry.cget("show"), "•")
                self.assertEqual(app.output_var.get(), "")

                # Clicking Show once reveals immediately
                app.on_generate()
                app.toggle_password_visibility()
                self.assertTrue(app._password_visible)
                self.assertEqual(app.password_entry.cget("show"), "")
            finally:
                if root.winfo_exists():
                    app.on_close()

    def test_low_03_change_master_dialog_uses_bruteforce_protector(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            now = [100.0]
            protector = BruteForceProtector(clock=lambda: now[0], free_attempts=2, max_delay_seconds=15.0)
            root = tk.Tk()
            root.withdraw()
            try:
                app = PasswordGeneratorApp(
                    root,
                    data_dir=Path(tmp),
                    kdf_params=FAST_SCRYPT,
                    brute_force_protector=protector,
                    language="en",
                )
                app.setup_pwd_var.set("MasterPass#2026!")
                app.setup_confirm_var.set("MasterPass#2026!")
                app.on_create_master_password()

                app._open_change_master_dialog()
                dialog = app._change_pwd_dialog
                self.assertIsNotNone(dialog)

                # 3 failed attempts trigger progressive backoff
                for _ in range(3):
                    dialog._old_var.set("WrongOldPass#2026")
                    dialog._new_var.set("NewMasterPass#2026")
                    dialog._confirm_var.set("NewMasterPass#2026")
                    dialog._submit_fn()

                self.assertGreater(protector.remaining_delay(), 0.0)

                # Attempt during backoff is blocked
                dialog._old_var.set("MasterPass#2026!")
                dialog._new_var.set("NewMasterPass#2026")
                dialog._confirm_var.set("NewMasterPass#2026")
                dialog._submit_fn()
                self.assertIn("Too many failed attempts", dialog._msg_var.get())

                # Advance mock clock past delay -> valid change succeeds
                now[0] += 5.0
                dialog._old_var.set("MasterPass#2026!")
                dialog._new_var.set("NewMasterPass#2026")
                dialog._confirm_var.set("NewMasterPass#2026")
                dialog._submit_fn()
                self.assertIsNone(app._change_pwd_dialog)
                self.assertEqual(protector.failures, 0)
            finally:
                if root.winfo_exists():
                    app.on_close()

    def test_low_04_windows_acl_hardening_invoked_on_new_dir(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            new_dir = Path(tmp) / "PasswordGenerator" / "security"
            with (
                patch("password_generator.security.paths.os.name", "nt"),
                patch("password_generator.security.paths._harden_windows_acl") as mock_acl,
            ):
                ensure_secure_dir(new_dir)
            mock_acl.assert_called_once_with(new_dir)


if __name__ == "__main__":
    unittest.main()
