"""P0 regression tests for GUI state isolation, chart cleanup, shutdown, and disclosures."""

import tempfile
import tkinter as tk
import unittest
from pathlib import Path

from app.chart_service import build_bmi_trend_figure
from app.database import DatabaseManager
from app.gui import BMICalculatorApp, MEDICAL_AND_PRIVACY_DISCLOSURE
from app.i18n import TranslationManager


class TestP0Regressions(unittest.TestCase):
    """Regression tests verifying P0 stabilization fixes."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_p0_gui.db"
        self.db = DatabaseManager(self.db_path)
        self.i18n = TranslationManager(Path(self.tmp_dir.name) / "settings.json")
        self.i18n.set_language("en", persist=False)
        self.app = BMICalculatorApp(self.db, translation_manager=self.i18n)
        self.app.withdraw()

    def tearDown(self) -> None:
        if not self.app._is_closing:
            self.app._on_close()
        self.tmp_dir.cleanup()

    def test_profile_switch_resets_result_and_inputs_and_preserves_history(self) -> None:
        # Create Alice and Bob
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        self.app.new_user_var.set("Bob")
        self.app._on_add_profile()

        # Bob is now active; calculate BMI for Bob
        self.assertIsNotNone(self.app.active_user)
        self.assertEqual(self.app.active_user.name, "Bob")
        self.app.weight_var.set("102.0")
        self.app.height_var.set("1.78")
        self.app._on_calculate()

        self.assertIsNotNone(self.app.last_result)
        self.assertEqual(self.app.bmi_value_label.cget("text"), "32.19")
        self.assertEqual(self.app.category_label.cget("text"), "Obese")
        self.assertIn("Bob", self.app.save_status_label.cget("text"))
        self.assertEqual(len(self.app.history_tree.get_children()), 1)

        # Switch to Alice
        self.app.profile_var.set("Alice")
        self.app._on_profile_selected()

        self.assertEqual(self.app.active_user.name, "Alice")
        self.assertIsNone(self.app.last_result)
        self.assertEqual(self.app.weight_var.get(), "")
        self.assertEqual(self.app.height_var.get(), "")
        self.assertEqual(self.app.bmi_value_label.cget("text"), "--")
        self.assertEqual(self.app.category_label.cget("text"), "No calculation yet")
        self.assertEqual(self.app.save_status_label.cget("text"), "")
        self.assertEqual(len(self.app.history_tree.get_children()), 0)

        # Switch back to Bob and verify Bob's saved history remains intact
        self.app.profile_var.set("Bob")
        self.app._on_profile_selected()
        self.assertEqual(self.app.active_user.name, "Bob")
        self.assertEqual(len(self.app.history_tree.get_children()), 1)
        self.assertIsNone(self.app.last_result)

    def test_repeated_profile_switching_does_not_accumulate_chart_widgets(self) -> None:
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        self.app.new_user_var.set("Bob")
        self.app._on_add_profile()

        for name in ("Alice", "Bob", "Alice", "Bob", "Alice"):
            self.app.profile_var.set(name)
            self.app._on_profile_selected()

        children = self.app.chart_container.winfo_children()
        self.assertEqual(len(children), 1)
        self.assertIsNotNone(self.app.current_figure)

    def test_safe_window_close_disposes_chart_resources(self) -> None:
        self.app._on_close()
        self.assertTrue(self.app._is_closing)
        self.assertIsNone(self.app.chart_canvas)
        self.assertIsNone(self.app.current_figure)

    def test_empty_profile_chart_message_is_clear(self) -> None:
        fig = build_bmi_trend_figure(None, [])
        ax = fig.axes[0]
        self.assertEqual(ax.get_title(), "BMI Evolution")
        self.assertIn("No user profile selected.", ax.texts[0].get_text())

    def test_medical_and_privacy_disclosures_present_in_ui_and_readme(self) -> None:
        for phrase in (
            "children",
            "muscular athletes",
            "Pregnancy",
            "cannot diagnose",
            "not authenticated accounts",
            "unencrypted SQLite",
        ):
            self.assertIn(phrase, MEDICAL_AND_PRIVACY_DISCLOSURE)

        readme_path = Path(__file__).resolve().parent.parent / "README.md"
        readme_text = readme_path.read_text(encoding="utf-8")
        self.assertIn("not authenticated accounts", readme_text.lower())
        self.assertIn("unencrypted", readme_text.lower())
        self.assertIn("children", readme_text.lower())


if __name__ == "__main__":
    unittest.main()
