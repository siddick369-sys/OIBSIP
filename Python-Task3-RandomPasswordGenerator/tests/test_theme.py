"""Unit tests for the Light/Dark theme system and persistence."""

import json
from pathlib import Path
import sys
import tempfile
import tkinter as tk
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.gui import PasswordGeneratorApp
from password_generator.security.key_derivation import ScryptParams
from password_generator.security.preferences import (
    load_auto_lock_minutes,
    load_theme_preference,
    save_auto_lock_minutes,
    save_theme_preference,
)
from password_generator.security.session import SessionState
from password_generator.themes import DARK_PALETTE, LIGHT_PALETTE, THEME_DARK, THEME_LIGHT, get_palette

FAST_SCRYPT = ScryptParams(n=2**14, r=8, p=1, dklen=32)


class TestTheme(unittest.TestCase):
    """Tests for Light/Dark palettes, persistence, dynamic switch, and auth safety."""

    def test_palettes_light_and_dark(self) -> None:
        light = get_palette(THEME_LIGHT)
        dark = get_palette(THEME_DARK)
        self.assertEqual(light, LIGHT_PALETTE)
        self.assertEqual(dark, DARK_PALETTE)
        self.assertNotEqual(light.bg, dark.bg)
        self.assertNotEqual(light.card_bg, dark.card_bg)
        self.assertNotEqual(light.text, dark.text)

    def test_theme_persistence_missing_corrupted_and_coexistence(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            prefs = Path(tmp) / "preferences.json"
            self.assertEqual(load_theme_preference(prefs), THEME_LIGHT)

            prefs.write_text("{invalid json", encoding="utf-8")
            self.assertEqual(load_theme_preference(prefs), THEME_LIGHT)

            save_auto_lock_minutes(prefs, 10)
            save_theme_preference(prefs, THEME_DARK)
            self.assertEqual(load_theme_preference(prefs), THEME_DARK)
            self.assertEqual(load_auto_lock_minutes(prefs), 10)

            save_auto_lock_minutes(prefs, 15)
            self.assertEqual(load_theme_preference(prefs), THEME_DARK)
            self.assertEqual(load_auto_lock_minutes(prefs), 15)

            data = json.loads(prefs.read_text(encoding="utf-8"))
            self.assertEqual(set(data.keys()), {"auto_lock_minutes", "theme"})

    def test_dynamic_switch_preserves_session_output_and_auth_screens(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = tk.Tk()
            root.withdraw()
            try:
                app = PasswordGeneratorApp(root, data_dir=Path(tmp), kdf_params=FAST_SCRYPT)
                self.assertEqual(app._session.state, SessionState.UNINITIALIZED)
                self.assertEqual(app._theme_name, THEME_LIGHT)

                # Switch theme on setup screen without unlocking
                app.apply_theme(THEME_DARK, persist=True)
                self.assertEqual(app._theme_name, THEME_DARK)
                self.assertEqual(app._session.state, SessionState.UNINITIALIZED)
                self.assertEqual(root.cget("bg"), DARK_PALETTE.bg)

                # Create master password and verify dark theme remains active
                app.setup_pwd_var.set("MasterPass#2026!")
                app.setup_confirm_var.set("MasterPass#2026!")
                app.on_create_master_password()
                self.assertTrue(app._session.is_unlocked)
                self.assertEqual(app._theme_name, THEME_DARK)

                # Generate password, switch back to Light dynamically
                app.on_generate()
                generated = app.output_var.get()
                app.apply_theme(THEME_LIGHT, persist=True)
                self.assertEqual(app.output_var.get(), generated)
                self.assertEqual(len(app._history), 1)
                self.assertTrue(app._session.is_unlocked)
                self.assertEqual(root.cget("bg"), LIGHT_PALETTE.bg)

                # Verify no master password stored in preferences.json
                raw_prefs = app._prefs_path.read_text(encoding="utf-8")
                self.assertNotIn("MasterPass#2026!", raw_prefs)

                # Lock and switch theme on unlock screen -> stays locked
                app.lock_application()
                self.assertFalse(app._session.is_unlocked)
                app.apply_theme(THEME_DARK, persist=True)
                self.assertFalse(app._session.is_unlocked)
                self.assertEqual(root.cget("bg"), DARK_PALETTE.bg)
            finally:
                if root.winfo_exists():
                    app.on_close()


if __name__ == "__main__":
    unittest.main()
