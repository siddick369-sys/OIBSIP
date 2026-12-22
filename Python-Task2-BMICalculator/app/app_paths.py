"""PyInstaller-compatible resource and persistent user-data path helpers."""

from __future__ import annotations

import os
import sys
from pathlib import Path

APP_DIR_NAME = "BMI-Calculator"


def is_frozen() -> bool:
    """Return True when running from a PyInstaller bundle."""
    return bool(getattr(sys, "frozen", False))


def get_bundle_root() -> Path:
    """Return the root directory containing bundled read-only assets."""
    if is_frozen() and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent.parent


def get_resource_path(relative_path: str) -> Path:
    """Resolve a bundled asset path in both source (.py) and PyInstaller (.exe) modes."""
    return get_bundle_root() / relative_path


def get_user_data_root() -> Path:
    """Return the persistent writable root for database and settings files.

    When running as a frozen executable, stores data under %LOCALAPPDATA%\\BMI-Calculator
    so data survives across runs and never writes into temporary _MEIPASS directories.
    When running from source, uses the project root directory.
    """
    if is_frozen():
        base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        return Path(base) / APP_DIR_NAME
    return Path(__file__).resolve().parent.parent


def get_default_db_path() -> Path:
    """Return the persistent local SQLite database path."""
    return get_user_data_root() / "data" / "bmi_calculator.db"


def get_default_settings_path() -> Path:
    """Return the persistent local settings.json path."""
    return get_user_data_root() / "config" / "settings.json"
