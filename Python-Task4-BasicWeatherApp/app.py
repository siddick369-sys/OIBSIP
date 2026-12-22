"""Entry point for Basic Weather App (OIBSIP Python Task 4)."""

from __future__ import annotations

import argparse
import ctypes
import sys
import tkinter as tk

from weather_app.notifications.runner import run_background_check
from weather_app.ui.main_window import MainWindow


def _enable_windows_dpi_awareness() -> None:
    """Improve text crispness on Windows 10/11 high-DPI displays (100%/125%+)."""
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)  # type: ignore[attr-defined]
    except Exception:
        pass


def main(argv: list[str] | None = None) -> int:
    """Launch the desktop GUI or run a headless background notification check."""
    parser = argparse.ArgumentParser(description="Basic Weather App")
    parser.add_argument(
        "--background-check",
        action="store_true",
        help="Run headless weather alert and daily bulletin check",
    )
    parser.add_argument(
        "--daily-bulletin",
        action="store_true",
        help="Run headless daily weather bulletin check",
    )
    args = parser.parse_args(argv)

    if args.background_check:
        run_background_check(force_daily=False)
        return 0
    if args.daily_bulletin:
        run_background_check(force_daily=True)
        return 0

    _enable_windows_dpi_awareness()
    root = tk.Tk()
    MainWindow(root)
    root.mainloop()
    return 0


if __name__ == "__main__":
    sys.exit(main())
