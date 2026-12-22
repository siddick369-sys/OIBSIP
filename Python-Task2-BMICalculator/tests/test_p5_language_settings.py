"""Tests for language settings persistence, simultaneous theme+language storage, and app paths."""

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import app_paths
from app.i18n import TranslationManager
from app.theme_manager import ThemeManager


class TestP5LanguageSettingsAndPaths(unittest.TestCase):
    """Verify config/settings.json persistence and PyInstaller-aware path resolution."""

    def test_missing_or_corrupt_settings_defaults_to_french(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            settings = Path(tmp) / "config" / "settings.json"
            tm = TranslationManager(settings)
            self.assertEqual(tm.get_language(), "fr")

            settings.parent.mkdir(parents=True, exist_ok=True)
            settings.write_text("{corrupt-json", encoding="utf-8")
            tm2 = TranslationManager(settings)
            self.assertEqual(tm2.get_language(), "fr")

            settings.write_text(json.dumps({"language": "de"}), encoding="utf-8")
            tm3 = TranslationManager(settings)
            self.assertEqual(tm3.get_language(), "fr")

    def test_simultaneous_theme_and_language_persistence_without_overwrite(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            settings = Path(tmp) / "config" / "settings.json"
            i18n = TranslationManager(settings)
            theme = ThemeManager(settings)

            theme.set_theme("dark", persist=True)
            i18n.set_language("en", persist=True)

            # Reload fresh instances from the same settings file
            reloaded_theme = ThemeManager(settings)
            reloaded_i18n = TranslationManager(settings)
            self.assertEqual(reloaded_theme.get_current_theme(), "dark")
            self.assertEqual(reloaded_i18n.get_language(), "en")

            # Change theme back to light; language must remain 'en'
            reloaded_theme.set_theme("light", persist=True)
            final_i18n = TranslationManager(settings)
            final_theme = ThemeManager(settings)
            self.assertEqual(final_theme.get_current_theme(), "light")
            self.assertEqual(final_i18n.get_language(), "en")

    def test_write_permission_error_handled_gracefully(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            settings = Path(tmp) / "config" / "settings.json"
            i18n = TranslationManager(settings)
            with patch("app.settings_store.os.replace", side_effect=PermissionError("denied")):
                i18n.set_language("en", persist=True)
            self.assertEqual(i18n.get_language(), "en")

    def test_resource_paths_exist_and_frozen_user_data_uses_localappdata(self) -> None:
        self.assertTrue(app_paths.get_resource_path("assets/logo.png").exists())
        self.assertTrue(app_paths.get_resource_path("assets/logo.ico").exists())
        self.assertTrue(app_paths.get_resource_path("assets/splash.png").exists())

        with tempfile.TemporaryDirectory() as tmp:
            fake_bundle = Path(tmp) / "meipass"
            fake_local = Path(tmp) / "LocalAppData"
            with patch.object(app_paths, "is_frozen", return_value=True), \
                 patch.object(app_paths.sys, "_MEIPASS", str(fake_bundle), create=True), \
                 patch.dict(os.environ, {"LOCALAPPDATA": str(fake_local)}):
                self.assertEqual(
                    app_paths.get_resource_path("assets/logo.png"),
                    fake_bundle / "assets" / "logo.png",
                )
                self.assertEqual(
                    app_paths.get_default_db_path(),
                    fake_local / "BMI-Calculator" / "data" / "bmi_calculator.db",
                )
                self.assertEqual(
                    app_paths.get_default_settings_path(),
                    fake_local / "BMI-Calculator" / "config" / "settings.json",
                )
