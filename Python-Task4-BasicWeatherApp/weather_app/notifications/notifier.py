"""Windows 10/11 Toast notification sender via built-in WinRT PowerShell API."""

from __future__ import annotations

import subprocess
import sys


def _escape_ps(text: str) -> str:
    """Escape single quotes for PowerShell single-quoted strings."""
    return text.replace("'", "''")


def send_windows_toast(
    title: str,
    message: str,
    app_id: str = "BasicWeatherApp",
) -> bool:
    """Send a Windows Toast notification without external dependencies.

    Returns True if PowerShell exited with 0, False otherwise.
    """
    if sys.platform != "win32":
        return False

    safe_title = _escape_ps(title)
    safe_msg = _escape_ps(message)
    safe_app = _escape_ps(app_id)

    ps_script = (
        "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null; "
        "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null; "
        "$template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02); "
        "$textNodes = $template.GetElementsByTagName('text'); "
        f"$textNodes.Item(0).AppendChild($template.CreateTextNode('{safe_title}')) | Out-Null; "
        f"$textNodes.Item(1).AppendChild($template.CreateTextNode('{safe_msg}')) | Out-Null; "
        "$toast = [Windows.UI.Notifications.ToastNotification]::new($template); "
        f"[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{safe_app}').Show($toast)"
    )

    try:
        creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        result = subprocess.run(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_script],
            capture_output=True,
            text=True,
            timeout=10,
            creationflags=creationflags,
        )
        return result.returncode == 0
    except Exception:
        return False
