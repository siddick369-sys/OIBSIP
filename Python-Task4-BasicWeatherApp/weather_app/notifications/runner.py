"""Headless background runner for scheduled weather alerts and daily 11:00 bulletin."""

from __future__ import annotations

from datetime import datetime
from typing import Callable, Optional

from weather_app.config import ConfigManager
from weather_app.models import WeatherAppError
from weather_app.notifications.notifier import send_windows_toast
from weather_app.notifications.rules import (
    build_daily_bulletin,
    build_unavailable_bulletin,
    evaluate_unusual_weather,
)
from weather_app.notifications.state import NotificationStateManager
from weather_app.weather_service import WeatherService


def run_background_check(
    config_manager: Optional[ConfigManager] = None,
    state_manager: Optional[NotificationStateManager] = None,
    service: Optional[WeatherService] = None,
    notifier: Callable[[str, str], bool] = send_windows_toast,
    force_daily: bool = False,
    now: Optional[datetime] = None,
) -> int:
    """Execute one headless weather check for alerts and/or daily bulletin.

    Returns count of notifications sent.
    """
    cfg_mgr = config_manager or ConfigManager()
    cfg = cfg_mgr.load()
    if not cfg.notifications_enabled or cfg.last_city is None:
        return 0

    st_mgr = state_manager or NotificationStateManager()
    state = st_mgr.load()
    svc = service or WeatherService()
    owns_svc = service is None
    sent_count = 0

    try:
        try:
            report = svc.get_weather(
                cfg.last_city,
                temperature_unit=cfg.temperature_unit,
                wind_speed_unit=cfg.wind_speed_unit,
            )
        except WeatherAppError:
            if cfg.daily_bulletin_enabled and (
                force_daily
                or st_mgr.should_send_daily_bulletin(
                    state, cfg.daily_bulletin_hour, cfg.daily_bulletin_minute, now=now
                )
            ):
                fallback = build_unavailable_bulletin(cfg.last_city.name, lang=cfg.language)
                if notifier(fallback.title, fallback.message):
                    st_mgr.mark_daily_bulletin_sent(state, now=now)
                    st_mgr.save(state)
                    sent_count += 1
            return sent_count

        if cfg.unusual_alerts_enabled:
            alerts = evaluate_unusual_weather(report, lang=cfg.language)
            city_key = f"{cfg.last_city.latitude:.4f},{cfg.last_city.longitude:.4f}"
            keys_to_send = set(
                st_mgr.filter_and_update_alerts(
                    state, city_key, [a.condition_key for a in alerts], now=now
                )
            )
            for alert in alerts:
                if alert.condition_key in keys_to_send:
                    if notifier(alert.title, alert.message):
                        sent_count += 1

        if cfg.daily_bulletin_enabled and (
            force_daily
            or st_mgr.should_send_daily_bulletin(
                state, cfg.daily_bulletin_hour, cfg.daily_bulletin_minute, now=now
            )
        ):
            bulletin = build_daily_bulletin(report, lang=cfg.language)
            if notifier(bulletin.title, bulletin.message):
                st_mgr.mark_daily_bulletin_sent(state, now=now)
                sent_count += 1

        st_mgr.save(state)
        return sent_count
    finally:
        if owns_svc:
            svc.close()
