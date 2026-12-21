"""Application entry point for the BMI Calculator (Advanced Edition)."""

from __future__ import annotations

import logging
import sys
from pathlib import Path

from app.database import DatabaseManager
from app.gui import BMICalculatorApp


def enable_windows_dpi_awareness() -> None:
    """Enable per-monitor DPI awareness on Windows before creating the Tk root."""
    if sys.platform == "win32":
        try:
            import ctypes

            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except Exception:
            pass


def configure_logging() -> None:
    """Configure application logging without recording personal measurement data."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )


def get_default_db_path() -> Path:
    """Return the default local SQLite database path under data/."""
    project_root = Path(__file__).resolve().parent
    return project_root / "data" / "bmi_calculator.db"


def main() -> None:
    """Initialize DPI awareness, logging, and launch the Tkinter BMI Calculator GUI."""
    enable_windows_dpi_awareness()
    configure_logging()
    db_manager = DatabaseManager(get_default_db_path())
    app = BMICalculatorApp(db_manager)
    app.mainloop()


if __name__ == "__main__":
    main()
