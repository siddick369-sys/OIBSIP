"""GUI integration tests for P5 bilingual UI, splash screen, and theme+language matrix."""

import tempfile
import unittest
from pathlib import Path

from app.database import DatabaseManager
from app.gui import BMICalculatorApp
from app.i18n import TranslationManager
from app.splash import SplashScreen
from app.theme_manager import ThemeManager


class TestPhase5BilingualGUI(unittest.TestCase):
    """Verify live language switching, state preservation, splash screen, and 4-mode compatibility."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp_dir.name)
        self.db_path = self.root / "test_p5.db"
        self.settings_path = self.root / "config" / "settings.json"
        self.db = DatabaseManager(self.db_path)
        self.tm = ThemeManager(self.settings_path)
        self.i18n = TranslationManager(self.settings_path)
        self.app = BMICalculatorApp(
            self.db,
            theme_manager=self.tm,
            translation_manager=self.i18n,
        )
        self.app.withdraw()

    def tearDown(self) -> None:
        if not self.app._is_closing:
            self.app._on_close()
        self.tmp_dir.cleanup()

    def test_default_french_and_live_switch_preserves_inputs_profile_and_result(self) -> None:
        self.assertEqual(self.app.i18n.get_language(), "fr")
        self.assertEqual(self.app.calculate_btn.cget("text"), self.i18n.t("calculate_btn"))

        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        self.app.weight_var.set("102.0")
        self.app.height_var.set("1.78")
        self.app._on_calculate()

        self.assertEqual(self.app.category_label.cget("text"), "Obésité")
        self.assertEqual(len(self.app.history_tree.get_children()), 1)

        # Switch to English without losing inputs, active profile, result, or history
        self.app.set_language("en")
        self.assertEqual(self.app.i18n.get_language(), "en")
        self.assertEqual(self.app.active_user.name, "Alice")
        self.assertEqual(self.app.weight_var.get(), "102.0")
        self.app.assert_val = self.assertEqual(self.app.height_var.get(), "1.78")
        self.assertEqual(self.app.bmi_value_label.cget("text"), "32.19")
        self.assertEqual(self.app.category_label.cget("text"), "Obese")
        self.assertEqual(self.app.calculate_btn.cget("text"), self.i18n.t("calculate_btn"))
        self.assertNotEqual(self.app.calculate_btn.cget("text"), "Calculer l'IMC")
        self.assertEqual(len(self.app.history_tree.get_children()), 1)

        # Switch back to French
        self.app.set_language("fr")
        self.assertEqual(self.app.category_label.cget("text"), "Obésité")

    def test_all_four_theme_and_language_combinations_and_splash(self) -> None:
        self.app.new_user_var.set("Bob")
        self.app._on_add_profile()
        self.app.weight_var.set("70")
        self.app.height_var.set("1.75")
        self.app._on_calculate()

        for lang in ("fr", "en"):
            for theme in ("light", "dark"):
                self.app.set_language(lang)
                self.app.set_theme(theme)
                self.app.update_idletasks()
                self.assertEqual(self.app.i18n.get_language(), lang)
                self.assertEqual(self.app.theme_manager.get_current_theme(), theme)

        splash = SplashScreen(
            self.app,
            translation_manager=self.i18n,
            theme_manager=self.tm,
        )
        splash.update_idletasks()
        self.assertTrue(splash.winfo_exists())
        splash.close()
        self.assertFalse(splash.winfo_exists())
