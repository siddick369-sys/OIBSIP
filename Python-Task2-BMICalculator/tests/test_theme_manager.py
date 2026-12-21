"""Unit tests for ThemeManager palettes, persistence, and error resilience."""

import json
import tempfile
import unittest
from pathlib import Path

from app.theme_manager import PALETTES, ThemeManager


class TestThemeManager(unittest.TestCase):
    """Tests covering Light/Dark palettes, JSON persistence, and fallback behavior."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.settings_path = Path(self.tmp_dir.name) / "config" / "settings.json"

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_default_light_when_config_absent(self) -> None:
        tm = ThemeManager(self.settings_path)
        self.assertEqual(tm.get_current_theme(), "light")
        self.assertEqual(tm.get_palette(), PALETTES["light"])

    def test_switch_and_persistence_across_restart(self) -> None:
        tm1 = ThemeManager(self.settings_path)
        saved = tm1.set_theme("dark")
        self.assertTrue(saved)
        self.assertEqual(tm1.get_current_theme(), "dark")
        self.assertTrue(self.settings_path.exists())

        # Simulated restart
        tm2 = ThemeManager(self.settings_path)
        self.assertEqual(tm2.get_current_theme(), "dark")
        self.assertEqual(tm2.get_palette(), PALETTES["dark"])

        # Toggle back to light
        new_theme = tm2.toggle_theme()
        self.assertEqual(new_theme, "light")
        tm3 = ThemeManager(self.settings_path)
        self.assertEqual(tm3.get_current_theme(), "light")

    def test_corrupted_json_falls_back_to_light(self) -> None:
        self.settings_path.parent.mkdir(parents=True, exist_ok=True)
        self.settings_path.write_text("{corrupt json", encoding="utf-8")

        tm = ThemeManager(self.settings_path)
        self.assertEqual(tm.get_current_theme(), "light")

    def test_unknown_theme_value_falls_back_to_light(self) -> None:
        self.settings_path.parent.mkdir(parents=True, exist_ok=True)
        self.settings_path.write_text(json.dumps({"theme": "neon_purple"}), encoding="utf-8")

        tm = ThemeManager(self.settings_path)
        self.assertEqual(tm.get_current_theme(), "light")

        tm.set_theme("invalid_theme", persist=False)
        self.assertEqual(tm.get_current_theme(), "light")

    def test_write_failure_handled_gracefully_without_crash(self) -> None:
        # Point settings_path to an existing directory so write/replace fails with OSError
        bad_path = Path(self.tmp_dir.name) / "dir_as_file"
        bad_path.mkdir(parents=True, exist_ok=True)

        tm = ThemeManager(bad_path)
        ok = tm.set_theme("dark", persist=True)
        self.assertFalse(ok)
        self.assertEqual(tm.get_current_theme(), "dark")

    def test_light_and_dark_palettes_are_complete_and_distinct(self) -> None:
        light = PALETTES["light"]
        dark = PALETTES["dark"]
        self.assertNotEqual(light.bg_main, dark.bg_main)
        self.assertNotEqual(light.bg_surface, dark.bg_surface)
        self.assertNotEqual(light.fg_primary, dark.fg_primary)
        self.assertNotEqual(light.chart_fig_bg, dark.chart_fig_bg)
        self.assertNotEqual(light.chart_ax_bg, dark.chart_ax_bg)
        self.assertNotEqual(light.chart_fg, dark.chart_fg)


if __name__ == "__main__":
    unittest.main()
