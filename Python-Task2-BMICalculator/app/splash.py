"""Lightweight non-blocking splash screen for BMI Calculator 2.0."""

from __future__ import annotations

import tkinter as tk
from pathlib import Path

from app.app_paths import get_resource_path
from app.i18n import TranslationManager
from app.theme_manager import ThemeManager


class SplashScreen(tk.Toplevel):
    """Frameless startup splash window displaying brand logo and title."""

    def __init__(
        self,
        master: tk.Misc,
        translation_manager: TranslationManager | None = None,
        theme_manager: ThemeManager | None = None,
    ) -> None:
        super().__init__(master)
        self.translation_manager = translation_manager or TranslationManager()
        self.theme_manager = theme_manager or ThemeManager()
        palette = self.theme_manager.get_palette()

        self.overrideredirect(True)
        self.configure(bg=palette.border, padx=2, pady=2)
        self._logo_image: tk.PhotoImage | None = None

        container = tk.Frame(self, bg=palette.bg_surface, padx=28, pady=24)
        container.pack(fill="both", expand=True)

        image_path = self._resolve_splash_image()
        if image_path is not None:
            try:
                raw_img = tk.PhotoImage(file=str(image_path))
                if raw_img.width() > 140:
                    factor = max(1, raw_img.width() // 110)
                    raw_img = raw_img.subsample(factor, factor)
                self._logo_image = raw_img
                tk.Label(
                    container,
                    image=self._logo_image,
                    bg=palette.bg_surface,
                ).pack(pady=(0, 12))
            except tk.TclError:
                self._logo_image = None

        tk.Label(
            container,
            text="BMI Calculator 2.0",
            font=("Segoe UI", 16, "bold"),
            fg=palette.fg_primary,
            bg=palette.bg_surface,
        ).pack()

        tk.Label(
            container,
            text="Personal BMI Tracking",
            font=("Segoe UI", 10),
            fg=palette.accent,
            bg=palette.bg_surface,
        ).pack(pady=(4, 12))

        loading_text = (
            "Chargement..."
            if self.translation_manager.get_language() == "fr"
            else "Loading..."
        )
        tk.Label(
            container,
            text=loading_text,
            font=("Segoe UI", 9),
            fg=palette.fg_secondary,
            bg=palette.bg_surface,
        ).pack()

        self.update_idletasks()
        width = max(340, self.winfo_reqwidth())
        height = max(230, self.winfo_reqheight())
        screen_w = self.winfo_screenwidth()
        screen_h = self.winfo_screenheight()
        pos_x = max(0, (screen_w - width) // 2)
        pos_y = max(0, (screen_h - height) // 2)
        self.geometry(f"{width}x{height}+{pos_x}+{pos_y}")
        self.lift()

    @staticmethod
    def _resolve_splash_image() -> Path | None:
        """Locate splash.png or logo.png in bundled/local assets."""
        for rel in ("assets/splash.png", "assets/logo.png"):
            candidate = get_resource_path(rel)
            if candidate.exists():
                return candidate
        return None

    def close(self) -> None:
        """Destroy the splash window safely."""
        try:
            if self.winfo_exists():
                self.destroy()
        except tk.TclError:
            pass
