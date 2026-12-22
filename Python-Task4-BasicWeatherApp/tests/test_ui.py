"""Targeted Tkinter GUI tests for MainWindow (offline, mocked service)."""

import tempfile
import tkinter as tk
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import Mock

from weather_app.config import AppConfig, ConfigManager
from weather_app.models import (
    CurrentWeather,
    DailyForecast,
    Location,
    NetworkError,
    WeatherReport,
)
from weather_app.units import TEMP_FAHRENHEIT, WIND_MPH
from weather_app.ui.main_window import MainWindow


def _sample_location(name: str = "Paris", country: str = "France", admin1: str = "Île-de-France") -> Location:
    return Location(
        id=2988507,
        name=name,
        latitude=48.85341,
        longitude=2.3488,
        country=country,
        admin1=admin1,
        timezone="Europe/Paris",
    )


def _sample_report(loc: Location | None = None) -> WeatherReport:
    target = loc or _sample_location()
    return WeatherReport(
        location=target,
        current=CurrentWeather(
            temperature=20.0,
            apparent_temperature=19.0,
            humidity=55.0,
            wind_speed=10.0,
            weather_code=1,
            observed_at="2026-06-06T12:00",
        ),
        daily_forecasts=[
            DailyForecast(date_str=f"2026-06-{6 + i:02d}", weather_code=i, temp_max=22.0 + i, temp_min=12.0 + i)
            for i in range(5)
        ],
        timezone="Europe/Paris",
        timezone_abbreviation="CEST",
        utc_offset_seconds=7200,
        temperature_unit="celsius",
        wind_speed_unit="kmh",
        fetched_at=datetime(2026, 6, 6, 12, 5, 0),
    )


class TestMainWindowUI(unittest.TestCase):
    """Tests MainWindow lifecycle, state, theme, units, and concurrency guards."""

    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.config_path = Path(self.tmpdir.name) / "config.json"
        self.config_mgr = ConfigManager(self.config_path)
        self.mock_service = Mock()
        self.root = tk.Tk()
        self.root.withdraw()
        self.win = MainWindow(
            self.root,
            service=self.mock_service,
            config_manager=self.config_mgr,
            auto_restore=False,
        )

    def tearDown(self) -> None:
        if not self.win._is_closing:
            self.win._on_close()
        self.tmpdir.cleanup()

    def test_window_initializes_with_defaults(self) -> None:
        self.assertEqual(self.win.config.theme, "light")
        self.assertEqual(self.win.config.temperature_unit, "celsius")
        self.assertEqual(self.win.config.wind_speed_unit, "kmh")
        self.assertEqual(len(self.win.day_cards), 5)

    def test_loading_state_toggles_controls(self) -> None:
        self.win._set_loading(True, "Loading...")
        self.assertTrue(self.win._is_loading)
        self.assertEqual(str(self.win.search_btn.cget("state")), "disabled")
        self.win._set_loading(False)
        self.assertFalse(self.win._is_loading)
        self.assertEqual(str(self.win.search_btn.cget("state")), "normal")

    def test_multiple_search_results_show_disambiguation(self) -> None:
        c1 = _sample_location("Paris", "France", "Île-de-France")
        c2 = _sample_location("Paris", "United States", "Texas")
        self.win._request_seq = 1
        self.win._handle_worker_message(1, "search_ok", [c1, c2])
        self.assertEqual(self.win.disambig_listbox.size(), 2)
        self.assertEqual(self.win.disambig_frame.winfo_manager(), "grid")

    def test_stale_response_is_ignored(self) -> None:
        self.win._request_seq = 5
        report = _sample_report()
        self.win._handle_worker_message(3, "weather_ok", report)
        self.assertIsNone(self.win._current_report)

    def test_unit_toggles_are_independent_and_update_display(self) -> None:
        report = _sample_report()
        self.win._request_seq = 1
        self.win._handle_worker_message(1, "weather_ok", report)
        self.assertEqual(self.win.current_temp_label.cget("text"), "20.0°C")

        self.win.toggle_temperature_unit()
        self.assertEqual(self.win.config.temperature_unit, TEMP_FAHRENHEIT)
        self.assertEqual(self.win.config.wind_speed_unit, "kmh")
        self.assertEqual(self.win.current_temp_label.cget("text"), "68.0°F")

        self.win.toggle_wind_unit()
        self.assertEqual(self.win.config.wind_speed_unit, WIND_MPH)
        self.assertIn("mph", self.win.wind_label.cget("text"))

    def test_theme_toggle_persists(self) -> None:
        self.win.toggle_theme()
        self.assertEqual(self.win.config.theme, "dark")
        reloaded = self.config_mgr.load()
        self.assertEqual(reloaded.theme, "dark")

    def test_network_error_displays_banner(self) -> None:
        self.win._request_seq = 2
        self.win._handle_worker_message(2, "error", NetworkError("Request timed out"))
        self.assertEqual(self.win.banner_label.winfo_manager(), "grid")
        self.assertTrue(len(self.win.banner_label.cget("text")) > 0)

    def test_clean_close_cancels_polling_and_closes_service(self) -> None:
        self.win._on_close()
        self.assertTrue(self.win._is_closing)
        self.assertIsNone(self.win._poll_job)
        self.mock_service.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
