"""Windows Task Scheduler integration (user-level, no admin privileges required)."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path
from typing import Callable


class TaskSchedulerManager:
    """Creates and removes user-level Windows scheduled tasks for background weather checks."""

    TASK_ALERTS = "BasicWeatherApp_Alerts"
    TASK_DAILY = "BasicWeatherApp_DailyBulletin"

    def __init__(
        self,
        runner: Callable[..., subprocess.CompletedProcess[str]] | None = None,
    ) -> None:
        self._run = runner or subprocess.run

    @staticmethod
    def build_launch_command(flag: str) -> str:
        """Build the command string for Task Scheduler (supports both .exe and python)."""
        if getattr(sys, "frozen", False):
            exe = Path(sys.executable).resolve()
            return f'"{exe}" {flag}'
        python_exe = Path(sys.executable).resolve()
        pythonw = python_exe.with_name("pythonw.exe")
        interp = pythonw if pythonw.exists() else python_exe
        app_py = Path(__file__).resolve().parents[2] / "app.py"
        return f'"{interp}" "{app_py}" {flag}'

    def install_tasks(self, daily_hour: int = 11, daily_minute: int = 0) -> bool:
        """Register hourly alert check and daily bulletin scheduled tasks."""
        alerts_cmd = self.build_launch_command("--background-check")
        daily_cmd = self.build_launch_command("--daily-bulletin")
        start_time = f"{daily_hour:02d}:{daily_minute:02d}"

        res1 = self._schtasks(
            ["/Create", "/F", "/SC", "HOURLY", "/MO", "1", "/TN", self.TASK_ALERTS, "/TR", alerts_cmd]
        )
        res2 = self._schtasks(
            ["/Create", "/F", "/SC", "DAILY", "/ST", start_time, "/TN", self.TASK_DAILY, "/TR", daily_cmd]
        )
        return res1 and res2

    def uninstall_tasks(self) -> bool:
        """Remove scheduled tasks created by BasicWeatherApp."""
        res1 = self._schtasks(["/Delete", "/F", "/TN", self.TASK_ALERTS])
        res2 = self._schtasks(["/Delete", "/F", "/TN", self.TASK_DAILY])
        return res1 or res2

    def _schtasks(self, args: list[str]) -> bool:
        try:
            creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            proc = self._run(
                ["schtasks.exe", *args],
                capture_output=True,
                text=False,
                timeout=10,
                creationflags=creationflags,
            )
            return proc.returncode == 0
        except Exception:
            return False
