"""Unit tests for JSON configuration persistence using TemporaryDirectory."""

import tempfile
import unittest
from pathlib import Path

from weather_app.config import AppConfig, ConfigManager
from weather_app.models import Location
from weather_app.units import TEMP_FAHRENHEIT, WIND_MPH


class TestConfigManager(unittest.TestCase):
    """Tests missing config, corrupted JSON recovery, and atomic persistence."""

    def test_missing_config_returns_defaults(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            mgr = ConfigManager(Path(tmpdir) / "nested" / "config.json")
            cfg = mgr.load()
            self.assertIsNone(cfg.last_city)
            self.assertEqual(cfg.temperature_unit, "celsius")
            self.assertEqual(cfg.wind_speed_unit, "kmh")
            self.assertEqual(cfg.theme, "light")

    def test_corrupted_json_recovers_to_defaults(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "config.json"
            path.write_text("{corrupt json!!!", encoding="utf-8")
            mgr = ConfigManager(path)
            cfg = mgr.load()
            self.assertIsNone(cfg.last_city)
            self.assertEqual(cfg.theme, "light")

    def test_save_and_reload_persistence(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "BasicWeatherApp" / "config.json"
            mgr = ConfigManager(path)
            loc = Location(
                id=2988507,
                name="Paris",
                latitude=48.85341,
                longitude=2.3488,
                country="France",
                admin1="Île-de-France",
                timezone="Europe/Paris",
            )
            saved = AppConfig(
                last_city=loc,
                temperature_unit=TEMP_FAHRENHEIT,
                wind_speed_unit=WIND_MPH,
                theme="dark",
                language="fr",
            )
            mgr.save(saved)
            reloaded = mgr.load()
            self.assertIsNotNone(reloaded.last_city)
            assert reloaded.last_city is not None
            self.assertEqual(reloaded.last_city.name, "Paris")
            self.assertAlmostEqual(reloaded.last_city.latitude, 48.85341)
            self.assertEqual(reloaded.temperature_unit, TEMP_FAHRENHEIT)
            self.assertEqual(reloaded.wind_speed_unit, WIND_MPH)
            self.assertEqual(reloaded.theme, "dark")
            self.assertEqual(reloaded.language, "fr")


if __name__ == "__main__":
    unittest.main()
