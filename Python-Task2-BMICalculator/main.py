"""Application entry point for the BMI Calculator (Advanced Edition)."""

from __future__ import annotations

import logging
import sys
from pathlib import Path

from app.app_paths import get_default_db_path as resolve_default_db_path
from app.database import DatabaseManager
from app.gui import BMICalculatorApp
from app.i18n import TranslationManager
from app.splash import SplashScreen
from app.theme_manager import ThemeManager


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
    """Return the persistent local SQLite database path."""
    return resolve_default_db_path()


def main() -> None:
    """Initialize DPI awareness, logging, and launch the Tkinter BMI Calculator GUI."""
    enable_windows_dpi_awareness()
    configure_logging()
    translation_manager = TranslationManager()
    theme_manager = ThemeManager()
    db_manager = DatabaseManager(get_default_db_path())
    app = BMICalculatorApp(
        db_manager,
        theme_manager=theme_manager,
        translation_manager=translation_manager,
    )
    app.withdraw()
    splash = SplashScreen(
        app,
        translation_manager=translation_manager,
        theme_manager=theme_manager,
    )
    splash.update()

    def _reveal_main_window() -> None:
        splash.close()
        try:
            if app.winfo_exists():
                app.deiconify()
                app.lift()
        except Exception:
            pass

    app.after(400, _reveal_main_window)
    app.mainloop()


if __name__ == "__main__":
    main()
