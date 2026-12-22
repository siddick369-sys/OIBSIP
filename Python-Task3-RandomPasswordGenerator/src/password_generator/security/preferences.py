"""Non-sensitive user preferences stored separately from security configuration."""

from __future__ import annotations

import json
from pathlib import Path

from ..i18n import DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, normalize_language
from ..themes import DEFAULT_THEME, THEME_CHOICES, normalize_theme
from .paths import MAX_CONFIG_FILE_BYTES, StorageError, atomic_write_text, read_bounded_text

AUTO_LOCK_CHOICES: tuple[int, ...] = (1, 5, 10, 15, 0)
DEFAULT_AUTO_LOCK_MINUTES: int = 5


def _load_raw_preferences(prefs_path: Path) -> dict[str, object]:
    if not prefs_path.exists():
        return {}
    try:
        raw = read_bounded_text(prefs_path, MAX_CONFIG_FILE_BYTES)
        data = json.loads(raw)
        if isinstance(data, dict):
            return data
    except (StorageError, json.JSONDecodeError, OSError):
        pass
    return {}


def _save_raw_preferences(prefs_path: Path, data: dict[str, object]) -> None:
    atomic_write_text(prefs_path, json.dumps(data, indent=2))


def load_auto_lock_minutes(prefs_path: Path) -> int:
    """Load auto-lock timeout in minutes (0 = disabled), falling back to default."""
    data = _load_raw_preferences(prefs_path)
    val = data.get("auto_lock_minutes", DEFAULT_AUTO_LOCK_MINUTES)
    if not isinstance(val, bool) and isinstance(val, int) and val in AUTO_LOCK_CHOICES:
        return val
    return DEFAULT_AUTO_LOCK_MINUTES


def save_auto_lock_minutes(prefs_path: Path, minutes: int) -> None:
    """Persist auto-lock timeout preference atomically without overwriting other keys."""
    if isinstance(minutes, bool) or not isinstance(minutes, int) or minutes not in AUTO_LOCK_CHOICES:
        raise ValueError("Invalid auto-lock timeout choice.")
    data = _load_raw_preferences(prefs_path)
    data["auto_lock_minutes"] = minutes
    _save_raw_preferences(prefs_path, data)


def load_theme_preference(prefs_path: Path) -> str:
    """Load persisted UI theme ('light' or 'dark'), defaulting to 'light'."""
    data = _load_raw_preferences(prefs_path)
    return normalize_theme(data.get("theme", DEFAULT_THEME))


def save_theme_preference(prefs_path: Path, theme: str) -> None:
    """Persist non-sensitive UI theme preference atomically."""
    if not isinstance(theme, str) or theme.strip().lower() not in THEME_CHOICES:
        raise ValueError("Invalid theme choice.")
    data = _load_raw_preferences(prefs_path)
    data["theme"] = theme.strip().lower()
    _save_raw_preferences(prefs_path, data)


def load_language_preference(prefs_path: Path) -> str:
    """Load persisted UI language ('fr' or 'en'), defaulting to 'fr'."""
    data = _load_raw_preferences(prefs_path)
    return normalize_language(data.get("language", DEFAULT_LANGUAGE))


def save_language_preference(prefs_path: Path, language: str) -> None:
    """Persist non-sensitive UI language preference atomically."""
    if not isinstance(language, str) or language.strip().lower() not in SUPPORTED_LANGUAGES:
        raise ValueError("Invalid language choice.")
    data = _load_raw_preferences(prefs_path)
    data["language"] = language.strip().lower()
    _save_raw_preferences(prefs_path, data)
