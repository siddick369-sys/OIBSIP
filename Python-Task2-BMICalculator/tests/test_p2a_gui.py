"""GUI integration tests for Phase 2A (Analytics Dashboard & International Units)."""

import tempfile
import unittest
from pathlib import Path

from app.database import DatabaseManager
from app.gui import BMICalculatorApp
from app.i18n import TranslationManager


class TestPhase2AGUI(unittest.TestCase):
    """Tests covering unit switching, canonical storage, and analytics isolation in GUI."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_p2a_gui.db"
        self.db = DatabaseManager(self.db_path)
        self.i18n = TranslationManager(Path(self.tmp_dir.name) / "settings.json")
        self.i18n.set_language("en", persist=False)
        self.app = BMICalculatorApp(self.db, translation_manager=self.i18n)
        self.app.withdraw()

    def tearDown(self) -> None:
        if not self.app._is_closing:
            self.app._on_close()
        self.tmp_dir.cleanup()

    def test_imperial_input_stores_canonical_metric_and_updates_analytics(self) -> None:
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()

        # Switch to lb and in
        self.app.weight_unit_var.set("lb")
        self.app._on_weight_unit_changed()
        self.app.height_unit_var.set("in")
        self.app._on_height_unit_changed()

        self.app.weight_var.set("154.32")
        self.app.height_var.set("68.9")
        self.app._on_calculate()

        # Verify canonical metric stored in SQLite
        records = self.app.history_service.get_user_history(self.app.active_user.id)
        self.assertEqual(len(records), 1)
        self.assertAlmostEqual(records[0].weight_kg, 70.0, delta=0.01)
        self.assertAlmostEqual(records[0].height_m, 1.75, delta=0.01)
        self.assertAlmostEqual(records[0].bmi, 22.86, delta=0.01)

        # Verify analytics KPI tiles updated
        self.assertEqual(self.app.kpi_labels["count"].cget("text"), "1")
        self.assertIn("22.8", self.app.kpi_labels["current_bmi"].cget("text"))
        self.assertEqual(self.app.kpi_labels["trend_7d"].cget("text"), "Insufficient data")

    def test_unit_switching_converts_valid_input_and_clears_invalid_input(self) -> None:
        self.app.weight_var.set("70")
        self.app.weight_unit_var.set("lb")
        self.app._on_weight_unit_changed()
        self.assertEqual(self.app.weight_var.get(), "154.32")

        # Invalid text is cleared rather than silently reinterpreted
        self.app.weight_var.set("not-a-number")
        self.app.weight_unit_var.set("kg")
        self.app._on_weight_unit_changed()
        self.assertEqual(self.app.weight_var.get(), "")

    def test_analytics_isolated_across_profile_switch(self) -> None:
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        self.app.weight_var.set("60")
        self.app.height_var.set("1.70")
        self.app._on_calculate()

        self.app.new_user_var.set("Bob")
        self.app._on_add_profile()
        # Bob has 0 measurements
        self.assertEqual(self.app.kpi_labels["count"].cget("text"), "0")
        self.assertEqual(self.app.kpi_labels["current_bmi"].cget("text"), "--")
        self.assertEqual(self.app.kpi_labels["average_bmi"].cget("text"), "--")


if __name__ == "__main__":
    unittest.main()
