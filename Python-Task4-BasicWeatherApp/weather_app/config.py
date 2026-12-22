"""Local JSON configuration persistence under %LOCALAPPDATA%\\BasicWeatherApp."""

from __future__ import annotations

import json
import os
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

from weather_app.models import Location
from weather_app.units import (
    TEMP_CELSIUS,
    VALID_TEMP_UNITS,
    VALID_WIND_UNITS,
    WIND_KMH,
)

VALID_THEMES = ("light", "dark")
VALID_LANGUAGES = ("en", "fr")


def default_config_path() -> Path:
    """Return the default Windows/cross-platform user config file path."""
    base_dir = os.environ.get("LOCALAPPDATA")
    if base_dir:
        return Path(base_dir) / "BasicWeatherApp" / "config.json"
    return Path.home() / ".basic_weather_app" / "config.json"


@dataclass
class AppConfig:
    """Persisted user preferences."""

    last_city: Optional[Location] = None
    temperature_unit: str = TEMP_CELSIUS
    wind_speed_unit: str = WIND_KMH
    theme: str = "light"
    language: str = "en"
    notifications_enabled: bool = False
    unusual_alerts_enabled: bool = True
    daily_bulletin_enabled: bool = True
    daily_bulletin_hour: int = 11
    daily_bulletin_minute: int = 0
    background_autostart: bool = False
    notification_consent_asked: bool = False

    def to_dict(self) -> dict[str, Any]:
        """Serialize configuration to a JSON-compatible dict."""
        return {
            "last_city": self.last_city.to_dict() if self.last_city else None,
            "temperature_unit": self.temperature_unit,
            "wind_speed_unit": self.wind_speed_unit,
            "theme": self.theme,
            "language": self.language,
            "notifications_enabled": self.notifications_enabled,
            "unusual_alerts_enabled": self.unusual_alerts_enabled,
            "daily_bulletin_enabled": self.daily_bulletin_enabled,
            "daily_bulletin_hour": self.daily_bulletin_hour,
            "daily_bulletin_minute": self.daily_bulletin_minute,
            "background_autostart": self.background_autostart,
            "notification_consent_asked": self.notification_consent_asked,
        }


class ConfigManager:
    """Manages atomic loading and saving of AppConfig."""

    def __init__(self, config_path: Optional[Path] = None) -> None:
        self.config_path = Path(config_path) if config_path else default_config_path()

    def load(self) -> AppConfig:
        """Load configuration from disk, recovering safely if missing or corrupted."""
        if not self.config_path.exists():
            return AppConfig()

        try:
            raw_text = self.config_path.read_text(encoding="utf-8")
            data = json.loads(raw_text)
        except (OSError, ValueError):
            return AppConfig()

        if not isinstance(data, dict):
            return AppConfig()

        temp_unit = data.get("temperature_unit", TEMP_CELSIUS)
        if temp_unit not in VALID_TEMP_UNITS:
            temp_unit = TEMP_CELSIUS

        wind_unit = data.get("wind_speed_unit", WIND_KMH)
        if wind_unit not in VALID_WIND_UNITS:
            wind_unit = WIND_KMH

        theme = data.get("theme", "light")
        if theme not in VALID_THEMES:
            theme = "light"

        language = data.get("language", "en")
        if language not in VALID_LANGUAGES:
            language = "en"

        last_city: Optional[Location] = None
        raw_city = data.get("last_city")
        if isinstance(raw_city, dict):
            try:
                last_city = Location.from_dict(raw_city)
            except ValueError:
                last_city = None

        hour = data.get("daily_bulletin_hour", 11)
        if isinstance(hour, bool) or not isinstance(hour, int) or not (0 <= hour <= 23):
            hour = 11

        minute = data.get("daily_bulletin_minute", 0)
        if isinstance(minute, bool) or not isinstance(minute, int) or not (0 <= minute <= 59):
            minute = 0

        return AppConfig(
            last_city=last_city,
            temperature_unit=temp_unit,
            wind_speed_unit=wind_unit,
            theme=theme,
            language=language,
            notifications_enabled=bool(data.get("notifications_enabled", False)),
            unusual_alerts_enabled=bool(data.get("unusual_alerts_enabled", True)),
            daily_bulletin_enabled=bool(data.get("daily_bulletin_enabled", True)),
            daily_bulletin_hour=hour,
            daily_bulletin_minute=minute,
            background_autostart=bool(data.get("background_autostart", False)),
            notification_consent_asked=bool(data.get("notification_consent_asked", False)),
        )

    def save(self, config: AppConfig) -> None:
        """Atomically save configuration to disk."""
        self.config_path.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(config.to_dict(), indent=2, ensure_ascii=False)

        fd, tmp_name = tempfile.mkstemp(
            dir=str(self.config_path.parent),
            prefix=".config_",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(payload)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_name, self.config_path)
        except Exception:
            if os.path.exists(tmp_name):
                try:
                    os.unlink(tmp_name)
                except OSError:
                    pass
            raise
