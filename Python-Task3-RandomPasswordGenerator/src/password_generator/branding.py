"""Branding asset resolution (PyInstaller-safe) and lightweight splash screen."""

from __future__ import annotations

from pathlib import Path
import sys
import tkinter as tk
from tkinter import ttk

from .themes import THEME_DARK, ThemePalette

APP_VERSION = "2.0.0"


def get_branding_dir() -> Path:
    """Resolve assets/branding directory in source or PyInstaller (_MEIPASS) mode."""
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        return Path(meipass) / "assets" / "branding"
    return Path(__file__).resolve().parent.parent.parent / "assets" / "branding"


def get_icon_path() -> Path:
    return get_branding_dir() / "logo.ico"


def get_logo_path(theme_name: str) -> Path:
    filename = "logo_dark.png" if theme_name == THEME_DARK else "logo_light.png"
    candidate = get_branding_dir() / filename
    if candidate.exists():
        return candidate
    return get_branding_dir() / "logo.png"


class SplashScreen:
    """Lightweight, non-blocking startup splash screen."""

    def __init__(
        self,
        root: tk.Tk,
        *,
        title: str,
        palette: ThemePalette,
        duration_ms: int = 700,
    ) -> None:
        self._root = root
        self._window = tk.Toplevel(root)
        self._window.overrideredirect(True)
        self._window.configure(bg=palette.card_bg)
        self._window.geometry("360x200+200+200")
        self._after_id: str | None = None
        self._logo_photo: tk.PhotoImage | None = None

        frame = ttk.Frame(self._window, style="CardInner.TFrame", padding=20)
        frame.pack(fill="both", expand=True)

        logo_path = get_logo_path(palette.name)
        if logo_path.exists():
            try:
                self._logo_photo = tk.PhotoImage(file=str(logo_path)).subsample(4, 4)
                tk.Label(
                    frame, image=self._logo_photo, bg=palette.card_bg
                ).pack(pady=(0, 8))
            except tk.TclError:
                pass

        ttk.Label(frame, text=title, style="Body.TLabel", font=("Segoe UI", 12, "bold")).pack()
        ttk.Label(frame, text=f"v{APP_VERSION}", style="Muted.TLabel").pack(pady=(4, 0))

        self._after_id = self._window.after(duration_ms, self.close)

    @property
    def window(self) -> tk.Toplevel:
        return self._window

    def close(self) -> None:
        if self._after_id is not None:
            try:
                self._window.after_cancel(self._after_id)
            except tk.TclError:
                pass
            self._after_id = None
        try:
            if self._window.winfo_exists():
                self._window.destroy()
        except tk.TclError:
            pass
