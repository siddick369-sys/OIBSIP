"""GUI integration tests for P2D Light/Dark themes, Matplotlib, DB, and restore."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.backup_service import compute_file_sha256, create_backup
from app.bmi_calculator import calculate_bmi
from app.database import DatabaseManager
from app.export_service import export_profile_pdf
from app.gui import BMICalculatorApp
from app.history_service import HistoryService
from app.i18n import TranslationManager
from app.theme_manager import PALETTES, ThemeManager
from app.user_service import UserService


class TestPhase2DGUIThemes(unittest.TestCase):
    """Tests covering live theme switching, persistence, Matplotlib, and non-regression."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp_dir.name)
        self.db_path = self.root / "test_p2d.db"
        self.settings_path = self.root / "config" / "settings.json"
        self.db = DatabaseManager(self.db_path)
        self.tm = ThemeManager(self.settings_path)
        self.i18n = TranslationManager(self.settings_path)
        self.i18n.set_language("en", persist=False)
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

    def test_theme_switch_updates_widgets_matplotlib_and_preserves_data(self) -> None:
        self.app.new_user_var.set("Alice")
        self.app._on_add_profile()
        self.app.weight_var.set("68.5")
        self.app.height_var.set("1.75")
        self.app._on_calculate()

        db_sha_before = compute_file_sha256(self.db_path)
        fig_before = self.app.current_figure
        recorded_line_before = [
            line for line in fig_before.axes[0].get_lines() if line.get_label() == "Recorded BMI"
        ][0]
        ydata_before = list(recorded_line_before.get_ydata())

        # Light theme check
        light = PALETTES["light"]
        self.assertEqual(self.app.cget("bg"), light.bg_main)
        self.assertEqual(fig_before.get_facecolor()[:3], (1.0, 1.0, 1.0))

        # Switch to Dark
        self.app.set_theme("dark")
        dark = PALETTES["dark"]
        self.assertEqual(self.app.cget("bg"), dark.bg_main)
        self.assertEqual(self.app._surface_cards[0].cget("bg"), dark.bg_surface)
        self.assertEqual(self.app._kpi_tiles[0].cget("bg"), dark.bg_subsurface)
        self.assertEqual(self.app.result_card.cget("bg"), dark.cat_normal_bg)
        self.assertEqual(self.app.ttk_style.lookup("Treeview", "background"), dark.table_bg)

        # Matplotlib updated in-place with same Figure and exact same data
        self.assertIs(self.app.current_figure, fig_before)
        recorded_line_after = [
            line for line in fig_before.axes[0].get_lines() if line.get_label() == "Recorded BMI"
        ][0]
        self.assertEqual(list(recorded_line_after.get_ydata()), ydata_before)
        self.assertEqual(fig_before.axes[0].get_title(), "BMI Evolution — Alice")

        # Database untouched by theme switch
        self.assertEqual(compute_file_sha256(self.db_path), db_sha_before)

        # Switch back to Light
        self.app.set_theme("light")
        self.assertEqual(self.app.cget("bg"), light.bg_main)
        self.assertEqual(self.app.result_card.cget("bg"), light.cat_normal_bg)

    def test_theme_persists_on_relaunch_and_restore_works_in_dark_mode(self) -> None:
        self.app.set_theme("dark")
        self.app._on_close()

        # Reopen with new ThemeManager reading the same settings.json
        tm2 = ThemeManager(self.settings_path)
        app2 = BMICalculatorApp(self.db, theme_manager=tm2)
        app2.withdraw()
        try:
            self.assertEqual(app2.theme_manager.get_current_theme(), "dark")
            self.assertEqual(app2.cget("bg"), PALETTES["dark"].bg_main)

            # Prepare backup with Bob and restore while in Dark mode
            ext_db = DatabaseManager(self.root / "ext.db")
            ext_db.initialize()
            bob = UserService(ext_db).create_user("Bob")
            HistoryService(ext_db).record_measurement(bob.id, calculate_bmi(90.0, 1.80))
            bkp = self.root / "bob.sqlite"
            create_backup(ext_db, bkp)

            with (
                patch("app.gui.filedialog.askopenfilename", return_value=str(bkp)),
                patch("app.gui.messagebox.askyesno", return_value=True),
                patch("app.gui.messagebox.showinfo"),
            ):
                app2.restore_btn.invoke()

            self.assertEqual(app2.active_user.name, "Bob")
            self.assertEqual(app2.cget("bg"), PALETTES["dark"].bg_main)
            self.assertEqual(len(app2.history_tree.get_children()), 1)

            # PDF export remains printable/valid regardless of UI theme
            pdf_out = self.root / "bob_dark_mode_export.pdf"
            export_profile_pdf(
                app2.active_user,
                app2.history_service.get_chart_series(app2.active_user.id),
                pdf_out,
            )
            self.assertTrue(pdf_out.read_bytes().startswith(b"%PDF-"))
        finally:
            if not app2._is_closing:
                app2._on_close()


if __name__ == "__main__":
    unittest.main()
