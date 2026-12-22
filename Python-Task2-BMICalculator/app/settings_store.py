"""Atomic JSON settings store shared by theme and language preferences."""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from uuid import uuid4

logger = logging.getLogger(__name__)


def load_settings_dict(settings_path: Path) -> dict[str, object]:
    """Load settings.json safely, returning an empty dict on missing or corrupt files."""
    if not settings_path.exists():
        return {}
    try:
        raw = settings_path.read_text(encoding="utf-8")
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        logger.warning("Failed to read settings (%s); using defaults.", type(exc).__name__)
        return {}


def update_setting(settings_path: Path, key: str, value: object) -> bool:
    """Update a single key in settings.json atomically without overwriting other keys."""
    existing = load_settings_dict(settings_path)
    existing[key] = value
    tmp_path = settings_path.parent / f".settings_{uuid4().hex}.tmp"
    try:
        settings_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path.write_text(json.dumps(existing, indent=2), encoding="utf-8")
        os.replace(tmp_path, settings_path)
        return True
    except OSError as exc:
        logger.warning("Unable to save setting '%s' (%s).", key, type(exc).__name__)
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass
        return False
