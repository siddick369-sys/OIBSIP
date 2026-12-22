"""Offline unit tests for weather notification rules, deduplication, daily bulletin, and scheduler."""

import tempfile
import unittest
from datetime import datetime, timedelta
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
from weather_app.notifications.rules import (
    build_daily_bulletin,
    build_unavailable_bulletin,
    evaluate_unusual_weather,
)
from weather_app.notifications.runner import run_background_check
from weather_app.notifications.scheduler import TaskSchedulerManager
from weather_app.notifications.state import NotificationState, NotificationStateManager


def _loc(name: str = "Paris", lat: float = 48.85, lon: float = 2.35) -> Location:
    return Location(id=1, name=name, latitude=lat, longitude=lon, country="France", timezone="Europe/Paris")


def _report(
    temp: float = 20.0,
    wind: float = 10.0,
    code: int = 1,
    gusts: float | None = None,
    precip: float | None = None,
    loc: Location | None = None,
) -> WeatherReport:
    return WeatherReport(
        location=loc or _loc(),
        current=CurrentWeather(
            temperature=temp,
            apparent_temperature=temp - 1.0,
            humidity=60.0,
            wind_speed=wind,
            weather_code=code,
            observed_at="2026-12-22T11:00",
            wind_gusts=gusts,
            precipitation=precip,
        ),
        daily_forecasts=[
            DailyForecast(f"2026-12-{22 + i:02d}", code, temp + 2.0, temp - 3.0)
            for i in range(5)
        ],
        timezone="Europe/Paris",
        timezone_abbreviation="CET",
        utc_offset_seconds=3600,
        temperature_unit="celsius",
        wind_speed_unit="kmh",
        fetched_at=datetime(2026, 12, 22, 11, 0, 0),
    )


class TestNotificationRules(unittest.TestCase):
    """Tests unusual weather detection rules and daily bulletin generation."""

    def test_normal_weather_no_alerts(self) -> None:
        alerts = evaluate_unusual_weather(_report(temp=21.0, wind=15.0, code=1))
        self.assertEqual(alerts, [])

    def test_high_heat_alert(self) -> None:
        alerts = evaluate_unusual_weather(_report(temp=36.5))
        self.assertEqual([a.condition_key for a in alerts], ["high_heat"])

    def test_extreme_cold_alert(self) -> None:
        alerts = evaluate_unusual_weather(_report(temp=-2.0))
        self.assertEqual([a.condition_key for a in alerts], ["extreme_cold"])

    def test_strong_wind_and_gusts_alerts(self) -> None:
        alerts = evaluate_unusual_weather(_report(wind=55.0, gusts=75.0))
        keys = {a.condition_key for a in alerts}
        self.assertEqual(keys, {"strong_wind", "strong_gusts"})

    def test_heavy_rain_alert(self) -> None:
        alerts = evaluate_unusual_weather(_report(precip=12.5))
        self.assertEqual([a.condition_key for a in alerts], ["heavy_rain"])

    def test_wmo_thunderstorm_snow_fog_alerts(self) -> None:
        self.assertEqual(evaluate_unusual_weather(_report(code=95))[0].condition_key, "thunderstorm")
        self.assertEqual(evaluate_unusual_weather(_report(code=73))[0].condition_key, "snow")
        self.assertEqual(evaluate_unusual_weather(_report(code=45))[0].condition_key, "fog")

    def test_missing_optional_fields_never_invented(self) -> None:
        alerts = evaluate_unusual_weather(_report(gusts=None, precip=None))
        self.assertEqual(alerts, [])

    def test_daily_bulletin_and_unavailable_fallback(self) -> None:
        b = build_daily_bulletin(_report(temp=29.0, wind=12.0, code=2), lang="fr")
        self.assertIn("29°C", b.message)
        self.assertIn("Paris", b.title)
        u = build_unavailable_bulletin("Paris", lang="fr")
        self.assertIn("indisponible", u.message.lower())


class TestNotificationStateAndRunner(unittest.TestCase):
    """Tests deduplication, condition reset, daily 11:00 bulletin, and runner."""

    def test_deduplication_reset_and_reappearance(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            mgr = NotificationStateManager(Path(td) / "state.json", cooldown_hours=6.0)
            st = mgr.load()
            t0 = datetime(2026, 12, 22, 10, 0)

            # First occurrence -> sends
            self.assertEqual(mgr.filter_and_update_alerts(st, "48.85,2.35", ["high_heat"], now=t0), ["high_heat"])
            # 1 hour later -> suppressed
            self.assertEqual(mgr.filter_and_update_alerts(st, "48.85,2.35", ["high_heat"], now=t0 + timedelta(hours=1)), [])
            # Condition disappears -> cleared
            self.assertEqual(mgr.filter_and_update_alerts(st, "48.85,2.35", [], now=t0 + timedelta(hours=2)), [])
            # Condition reappears -> allowed again
            self.assertEqual(mgr.filter_and_update_alerts(st, "48.85,2.35", ["high_heat"], now=t0 + timedelta(hours=3)), ["high_heat"])

    def test_city_change_resets_alerts(self) -> None:
        mgr = NotificationStateManager(cooldown_hours=6.0)
        st = NotificationState()
        t0 = datetime(2026, 12, 22, 10, 0)
        mgr.filter_and_update_alerts(st, "48.85,2.35", ["fog"], now=t0)
        self.assertEqual(mgr.filter_and_update_alerts(st, "35.68,139.76", ["fog"], now=t0 + timedelta(minutes=5)), ["fog"])

    def test_daily_bulletin_schedule_and_no_duplicate(self) -> None:
        mgr = NotificationStateManager()
        st = NotificationState()
        before_11 = datetime(2026, 12, 22, 10, 59)
        at_11 = datetime(2026, 12, 22, 11, 0)
        after_11 = datetime(2026, 12, 22, 14, 30)

        self.assertFalse(mgr.should_send_daily_bulletin(st, 11, 0, now=before_11))
        self.assertTrue(mgr.should_send_daily_bulletin(st, 11, 0, now=at_11))
        mgr.mark_daily_bulletin_sent(st, now=at_11)
        self.assertFalse(mgr.should_send_daily_bulletin(st, 11, 0, now=after_11))

    def test_runner_disabled_sends_nothing(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            cfg_mgr = ConfigManager(Path(td) / "cfg.json")
            cfg_mgr.save(AppConfig(last_city=_loc(), notifications_enabled=False))
            notifier = Mock(return_value=True)
            sent = run_background_check(config_manager=cfg_mgr, notifier=notifier)
            self.assertEqual(sent, 0)
            notifier.assert_not_called()

    def test_runner_api_error_sends_unavailable_daily_bulletin(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            cfg_mgr = ConfigManager(Path(td) / "cfg.json")
            cfg_mgr.save(AppConfig(last_city=_loc(), notifications_enabled=True, daily_bulletin_enabled=True))
            st_mgr = NotificationStateManager(Path(td) / "state.json")
            svc = Mock()
            svc.get_weather.side_effect = NetworkError("Offline")
            notifier = Mock(return_value=True)

            sent = run_background_check(
                config_manager=cfg_mgr,
                state_manager=st_mgr,
                service=svc,
                notifier=notifier,
                now=datetime(2026, 12, 22, 11, 5),
            )
            self.assertEqual(sent, 1)
            notifier.assert_called_once()


class TestTaskSchedulerManager(unittest.TestCase):
    """Tests Windows Task Scheduler install/uninstall command construction."""

    def test_install_and_uninstall_tasks(self) -> None:
        mock_run = Mock()
        mock_run.return_value = Mock(returncode=0)
        sched = TaskSchedulerManager(runner=mock_run)

        self.assertTrue(sched.install_tasks(11, 0))
        self.assertEqual(mock_run.call_count, 2)
        self.assertTrue(sched.uninstall_tasks())
        self.assertEqual(mock_run.call_count, 4)


if __name__ == "__main__":
    unittest.main()
