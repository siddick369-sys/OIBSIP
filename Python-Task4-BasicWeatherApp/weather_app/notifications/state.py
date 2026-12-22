"""Atomic local persistence for notification deduplication and daily bulletin state."""

from __future__ import annotations

import json
import os
import tempfile
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Optional


def default_state_path() -> Path:
    """Return default notification_state.json path under %LOCALAPPDATA%\\BasicWeatherApp."""
    base_dir = os.environ.get("LOCALAPPDATA")
    if base_dir:
        return Path(base_dir) / "BasicWeatherApp" / "notification_state.json"
    return Path.home() / ".basic_weather_app" / "notification_state.json"


@dataclass
class NotificationState:
    """Tracks active/sent alerts and last daily bulletin date."""

    active_alerts: dict[str, str] = field(default_factory=dict)
    last_daily_bulletin_date: Optional[str] = None
    monitored_city_key: Optional[str] = None


class NotificationStateManager:
    """Manages atomic loading/saving and anti-spam deduplication."""

    DEFAULT_COOLDOWN_HOURS = 6.0

    def __init__(
        self,
        state_path: Optional[Path] = None,
        cooldown_hours: float = DEFAULT_COOLDOWN_HOURS,
    ) -> None:
        self.state_path = Path(state_path) if state_path else default_state_path()
        self.cooldown_hours = float(cooldown_hours)

    def load(self) -> NotificationState:
        """Load state from disk, recovering safely if missing or corrupted."""
        if not self.state_path.exists():
            return NotificationState()
        try:
            data = json.loads(self.state_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return NotificationState()
        if not isinstance(data, dict):
            return NotificationState()

        raw_alerts = data.get("active_alerts")
        alerts: dict[str, str] = {}
        if isinstance(raw_alerts, dict):
            for k, v in raw_alerts.items():
                if isinstance(k, str) and isinstance(v, str):
                    alerts[k] = v

        last_date = data.get("last_daily_bulletin_date")
        if not isinstance(last_date, str):
            last_date = None

        city_key = data.get("monitored_city_key")
        if not isinstance(city_key, str):
            city_key = None

        return NotificationState(
            active_alerts=alerts,
            last_daily_bulletin_date=last_date,
            monitored_city_key=city_key,
        )

    def save(self, state: NotificationState) -> None:
        """Atomically persist notification state to disk."""
        self.state_path.parent.mkdir(parents=True, exist_ok=True)
        payload: dict[str, Any] = {
            "active_alerts": state.active_alerts,
            "last_daily_bulletin_date": state.last_daily_bulletin_date,
            "monitored_city_key": state.monitored_city_key,
        }
        text = json.dumps(payload, indent=2, ensure_ascii=False)
        fd, tmp_name = tempfile.mkstemp(
            dir=str(self.state_path.parent),
            prefix=".notif_state_",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(text)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, self.state_path)
        except Exception:
            if os.path.exists(tmp_name):
                try:
                    os.unlink(tmp_name)
                except OSError:
                    pass
            raise

    def filter_and_update_alerts(
        self,
        state: NotificationState,
        city_key: str,
        condition_keys: list[str],
        now: Optional[datetime] = None,
    ) -> list[str]:
        """Return condition_keys that should be notified now, and update state.

        - Clears conditions that are no longer active so reappearance triggers again.
        - Suppresses duplicates within cooldown_hours.
        - Resets active_alerts if monitored city changed.
        """
        current_time = now or datetime.now()
        if state.monitored_city_key != city_key:
            state.active_alerts.clear()
            state.monitored_city_key = city_key

        present = set(condition_keys)
        for existing_key in list(state.active_alerts.keys()):
            if existing_key not in present:
                del state.active_alerts[existing_key]

        to_notify: list[str] = []
        cooldown = timedelta(hours=self.cooldown_hours)
        for key in condition_keys:
            last_sent_str = state.active_alerts.get(key)
            should_send = False
            if last_sent_str is None:
                should_send = True
            else:
                try:
                    last_sent = datetime.fromisoformat(last_sent_str)
                    if current_time - last_sent >= cooldown:
                        should_send = True
                except ValueError:
                    should_send = True

            if should_send:
                state.active_alerts[key] = current_time.isoformat(timespec="seconds")
                to_notify.append(key)

        return to_notify

    def should_send_daily_bulletin(
        self,
        state: NotificationState,
        target_hour: int = 11,
        target_minute: int = 0,
        now: Optional[datetime] = None,
    ) -> bool:
        """Return True if local time >= target_hour:target_minute and today's bulletin not yet sent."""
        current_time = now or datetime.now()
        today_str = current_time.strftime("%Y-%m-%d")
        if state.last_daily_bulletin_date == today_str:
            return False
        scheduled = current_time.replace(
            hour=target_hour, minute=target_minute, second=0, microsecond=0
        )
        return current_time >= scheduled

    def mark_daily_bulletin_sent(
        self, state: NotificationState, now: Optional[datetime] = None
    ) -> None:
        """Record that today's daily bulletin has been sent."""
        current_time = now or datetime.now()
        state.last_daily_bulletin_date = current_time.strftime("%Y-%m-%d")
