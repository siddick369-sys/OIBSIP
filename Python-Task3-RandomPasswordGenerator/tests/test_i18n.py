"""Unit tests for P6 French/English internationalization (i18n)."""

import json
from pathlib import Path
import sys
import tempfile
import tkinter as tk
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.gui import PasswordGeneratorApp
from password_generator.i18n import (
    DEFAULT_LANGUAGE,
    SUPPORTED_LANGUAGES,
    TRANSLATIONS,
    Translator,
    normalize_language,
    validate_translations,
)
from password_generator.security.key_derivation import ScryptParams
from password_generator.security.preferences import (
    load_auto_lock_minutes,
    load_language_preference,
    load_theme_preference,
    save_auto_lock_minutes,
    save_language_preference,
    save_theme_preference,
)
from password_generator.security.session import SessionState
from password_generator.themes import THEME_DARK, THEME_LIGHT

FAST_SCRYPT = ScryptParams(n=2**14, r=8, p=1, dklen=32)


class TestI18n(unittest.TestCase):
    """Tests for translation catalog, preferences migration, dynamic GUI switch, and 4x theme/lang."""

    def test_catalog_consistency_and_fallback(self) -> None:
        validate_translations()
        self.assertEqual(set(SUPPORTED_LANGUAGES), {"fr", "en"})
        self.assertEqual(DEFAULT_LANGUAGE, "fr")
        self.assertEqual(set(TRANSLATIONS["fr"].keys()), set(TRANSLATIONS["en"].keys()))

        tr = Translator("fr")
        self.assertEqual(tr.tr("gen.button"), "Générer un mot de passe")
        tr.set_language("en")
        self.assertEqual(tr.tr("gen.button"), "Generate Password")
        self.assertEqual(tr.tr("unknown.key"), "[unknown.key]")
        self.assertEqual(normalize_language("invalid"), "fr")

    def test_language_preference_persistence_migration_and_corruption(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            prefs = Path(tmp) / "preferences.json"
            # Missing file -> defaults to 'fr'
            self.assertEqual(load_language_preference(prefs), "fr")

            # Legacy file without 'language' key -> preserves theme/auto_lock and defaults to 'fr'
            save_theme_preference(prefs, THEME_DARK)
            save_auto_lock_minutes(prefs, 10)
            self.assertEqual(load_language_preference(prefs), "fr")

            # Save 'en' -> preserves theme and auto_lock
            save_language_preference(prefs, "en")
            self.assertEqual(load_language_preference(prefs), "en")
            self.assertEqual(load_theme_preference(prefs), THEME_DARK)
            self.assertEqual(load_auto_lock_minutes(prefs), 10)

            # Invalid language rejected
            with self.assertRaises(ValueError):
                save_language_preference(prefs, "de")

            # Corrupted file -> defaults to 'fr'
            prefs.write_text("{corrupt", encoding="utf-8")
            self.assertEqual(load_language_preference(prefs), "fr")

    def test_dynamic_language_switch_across_screens_and_themes(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = tk.Tk()
            root.withdraw()
            try:
                app = PasswordGeneratorApp(root, data_dir=Path(tmp), kdf_params=FAST_SCRYPT)
                # Default is French
                self.assertEqual(app._translator.language, "fr")
                self.assertEqual(app.create_master_btn.cget("text"), "Créer le mot de passe maître")

                # Switch to English on setup screen without unlocking
                app.apply_language("en", persist=True)
                self.assertEqual(app._translator.language, "en")
                self.assertEqual(app.create_master_btn.cget("text"), "Create Master Password")
                self.assertEqual(app._session.state, SessionState.UNINITIALIZED)

                # Create master password
                app.setup_pwd_var.set("MasterPass#2026!")
                app.setup_confirm_var.set("MasterPass#2026!")
                app.on_create_master_password()
                self.assertTrue(app._session.is_unlocked)

                # Generate password and switch EN -> FR dynamically
                app.on_generate()
                pwd = app.output_var.get()
                app._open_change_master_dialog()
                self.assertIsNotNone(app._change_pwd_dialog)

                app.apply_language("fr", persist=True)
                # Secondary dialog closed on language switch, session & password preserved
                self.assertIsNone(app._change_pwd_dialog)
                self.assertTrue(app._session.is_unlocked)
                self.assertEqual(app.output_var.get(), pwd)
                self.assertEqual(len(app._history), 1)
                self.assertEqual(app.generate_btn.cget("text"), "Générer un mot de passe")

                # Verify all 4 theme/language combinations work cleanly
                for theme in (THEME_LIGHT, THEME_DARK):
                    for lang in ("fr", "en"):
                        app.apply_theme(theme, persist=True)
                        app.apply_language(lang, persist=True)
                        self.assertEqual(app._theme_name, theme)
                        self.assertEqual(app._translator.language, lang)

                # Lock and verify unlock screen in French
                app.apply_language("fr", persist=True)
                app.lock_application()
                self.assertFalse(app._session.is_unlocked)
                self.assertEqual(app.unlock_btn.cget("text"), "Déverrouiller")
            finally:
                if root.winfo_exists():
                    app.on_close()

    def test_p6_2_all_buttons_history_and_change_dialog_translated(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = tk.Tk()
            root.withdraw()
            try:
                app = PasswordGeneratorApp(
                    root, data_dir=Path(tmp), kdf_params=FAST_SCRYPT, language="fr"
                )
                app.setup_pwd_var.set("MasterPass#2026!")
                app.setup_confirm_var.set("MasterPass#2026!")
                app.on_create_master_password()

                self.assertEqual(app.toggle_btn.cget("text"), "Afficher")
                self.assertEqual(app.copy_btn.cget("text"), "Copier")
                app.toggle_password_visibility()
                self.assertEqual(app.toggle_btn.cget("text"), "Masquer")

                app._open_change_master_dialog()
                self.assertIsNotNone(app._change_pwd_dialog)
                self.assertEqual(app._change_pwd_dialog.title(), "Changer le mot de passe maître")
                app._close_change_master_dialog()
            finally:
                if root.winfo_exists():
                    app.on_close()


if __name__ == "__main__":
    unittest.main()
