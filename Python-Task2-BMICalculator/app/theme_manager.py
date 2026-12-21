"""Centralized Light and Dark theme palettes, persistence, and Tkinter/Matplotlib styling."""

from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

logger = logging.getLogger(__name__)

VALID_THEMES: tuple[str, ...] = ("light", "dark")
DEFAULT_THEME = "light"


@dataclass(frozen=True)
class ThemePalette:
    """Color tokens for Tkinter widgets and Matplotlib charts."""

    name: str
    bg_main: str
    bg_surface: str
    bg_subsurface: str
    fg_primary: str
    fg_secondary: str
    accent: str
    accent_hover: str
    border: str
    button_bg: str
    button_fg: str
    button_hover: str
    button_disabled_bg: str
    button_disabled_fg: str
    entry_bg: str
    entry_fg: str
    entry_border: str
    table_bg: str
    table_fg: str
    table_heading_bg: str
    table_heading_fg: str
    table_select_bg: str
    table_select_fg: str
    success: str
    warning: str
    error: str
    # Category result card palettes (bg, border, fg)
    cat_underweight_bg: str
    cat_underweight_border: str
    cat_underweight_fg: str
    cat_normal_bg: str
    cat_normal_border: str
    cat_normal_fg: str
    cat_overweight_bg: str
    cat_overweight_border: str
    cat_overweight_fg: str
    cat_obese_bg: str
    cat_obese_border: str
    cat_obese_fg: str
    # Matplotlib chart tokens
    chart_fig_bg: str
    chart_ax_bg: str
    chart_fg: str
    chart_grid: str
    chart_spine: str
    chart_line: str
    chart_marker_face: str
    chart_legend_bg: str
    chart_legend_edge: str


PALETTES: dict[str, ThemePalette] = {
    "light": ThemePalette(
        name="light",
        bg_main="#F5F7FB",
        bg_surface="#FFFFFF",
        bg_subsurface="#F8FAFC",
        fg_primary="#1F2937",
        fg_secondary="#64748B",
        accent="#2563EB",
        accent_hover="#1D4ED8",
        border="#CBD5E1",
        button_bg="#E2E8F0",
        button_fg="#0F172A",
        button_hover="#CBD5E1",
        button_disabled_bg="#F1F5F9",
        button_disabled_fg="#94A3B8",
        entry_bg="#FFFFFF",
        entry_fg="#0F172A",
        entry_border="#CBD5E1",
        table_bg="#FFFFFF",
        table_fg="#0F172A",
        table_heading_bg="#E2E8F0",
        table_heading_fg="#0F172A",
        table_select_bg="#DBEAFE",
        table_select_fg="#1E3A8A",
        success="#15803D",
        warning="#B45309",
        error="#DC2626",
        cat_underweight_bg="#EFF6FF",
        cat_underweight_border="#93C5FD",
        cat_underweight_fg="#1D4ED8",
        cat_normal_bg="#F0FDF4",
        cat_normal_border="#86EFAC",
        cat_normal_fg="#15803D",
        cat_overweight_bg="#FFFBEB",
        cat_overweight_border="#FCD34D",
        cat_overweight_fg="#B45309",
        cat_obese_bg="#FEF2F2",
        cat_obese_border="#FCA5A5",
        cat_obese_fg="#B91C1C",
        chart_fig_bg="#FFFFFF",
        chart_ax_bg="#F8FAFC",
        chart_fg="#0F172A",
        chart_grid="#CBD5E1",
        chart_spine="#CBD5E1",
        chart_line="#0F172A",
        chart_marker_face="#2563EB",
        chart_legend_bg="#FFFFFF",
        chart_legend_edge="#CBD5E1",
    ),
    "dark": ThemePalette(
        name="dark",
        bg_main="#111827",
        bg_surface="#1F2937",
        bg_subsurface="#111827",
        fg_primary="#F9FAFB",
        fg_secondary="#9CA3AF",
        accent="#60A5FA",
        accent_hover="#3B82F6",
        border="#374151",
        button_bg="#374151",
        button_fg="#F9FAFB",
        button_hover="#4B5563",
        button_disabled_bg="#1F2937",
        button_disabled_fg="#6B7280",
        entry_bg="#111827",
        entry_fg="#F9FAFB",
        entry_border="#4B5563",
        table_bg="#111827",
        table_fg="#F9FAFB",
        table_heading_bg="#374151",
        table_heading_fg="#F9FAFB",
        table_select_bg="#1D4ED8",
        table_select_fg="#FFFFFF",
        success="#4ADE80",
        warning="#FBBF24",
        error="#F87171",
        cat_underweight_bg="#172554",
        cat_underweight_border="#3B82F6",
        cat_underweight_fg="#93C5FD",
        cat_normal_bg="#052E16",
        cat_normal_border="#22C55E",
        cat_normal_fg="#4ADE80",
        cat_overweight_bg="#451A03",
        cat_overweight_border="#F59E0B",
        cat_overweight_fg="#FBBF24",
        cat_obese_bg="#450A0A",
        cat_obese_border="#EF4444",
        cat_obese_fg="#FCA5A5",
        chart_fig_bg="#1F2937",
        chart_ax_bg="#111827",
        chart_fg="#F9FAFB",
        chart_grid="#374151",
        chart_spine="#4B5563",
        chart_line="#E5E7EB",
        chart_marker_face="#60A5FA",
        chart_legend_bg="#1F2937",
        chart_legend_edge="#4B5563",
    ),
}


def get_default_settings_path() -> Path:
    """Return the default path for config/settings.json."""
    project_root = Path(__file__).resolve().parent.parent
    return project_root / "config" / "settings.json"


class ThemeManager:
    """Manages active theme state, JSON preference persistence, and widget styling."""

    def __init__(self, settings_path: str | Path | None = None) -> None:
        self.settings_path = Path(settings_path) if settings_path is not None else get_default_settings_path()
        self._current_theme: str = DEFAULT_THEME
        self.load_preference()

    def get_current_theme(self) -> str:
        """Return the active theme name ('light' or 'dark')."""
        return self._current_theme

    def get_palette(self) -> ThemePalette:
        """Return the ThemePalette for the active theme."""
        return PALETTES[self._current_theme]

    def get_category_colors(self, category: str) -> tuple[str, str, str]:
        """Return (bg_color, border_color, fg_color) for a BMI category in the active theme."""
        p = self.get_palette()
        mapping = {
            "Underweight": (p.cat_underweight_bg, p.cat_underweight_border, p.cat_underweight_fg),
            "Normal": (p.cat_normal_bg, p.cat_normal_border, p.cat_normal_fg),
            "Overweight": (p.cat_overweight_bg, p.cat_overweight_border, p.cat_overweight_fg),
            "Obese": (p.cat_obese_bg, p.cat_obese_border, p.cat_obese_fg),
        }
        return mapping.get(category, (p.bg_surface, p.border, p.fg_primary))

    def set_theme(self, theme_name: str, *, persist: bool = True) -> bool:
        """Set active theme to 'light' or 'dark'; falls back to 'light' if unknown."""
        normalized = theme_name.strip().lower() if isinstance(theme_name, str) else DEFAULT_THEME
        self._current_theme = normalized if normalized in VALID_THEMES else DEFAULT_THEME
        if persist:
            return self.save_preference()
        return True

    def toggle_theme(self, *, persist: bool = True) -> str:
        """Toggle between 'light' and 'dark' and return the new theme name."""
        next_theme = "dark" if self._current_theme == "light" else "light"
        self.set_theme(next_theme, persist=persist)
        return self._current_theme

    def load_preference(self) -> str:
        """Load theme preference from settings.json, falling back safely to 'light'."""
        if not self.settings_path.exists():
            self._current_theme = DEFAULT_THEME
            return self._current_theme

        try:
            raw = self.settings_path.read_text(encoding="utf-8")
            data = json.loads(raw)
        except (OSError, json.JSONDecodeError, ValueError) as exc:
            logger.warning("Failed to read theme settings (%s); using default 'light'.", type(exc).__name__)
            self._current_theme = DEFAULT_THEME
            return self._current_theme

        if not isinstance(data, dict):
            self._current_theme = DEFAULT_THEME
            return self._current_theme

        theme_val = data.get("theme", DEFAULT_THEME)
        if isinstance(theme_val, str) and theme_val.strip().lower() in VALID_THEMES:
            self._current_theme = theme_val.strip().lower()
        else:
            self._current_theme = DEFAULT_THEME
        return self._current_theme

    def save_preference(self) -> bool:
        """Persist current theme preference atomically to settings.json without crashing."""
        tmp_path = self.settings_path.parent / f".settings_{uuid4().hex}.tmp"
        try:
            self.settings_path.parent.mkdir(parents=True, exist_ok=True)
            payload = {"theme": self._current_theme}
            tmp_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            os.replace(tmp_path, self.settings_path)
            return True
        except OSError as exc:
            logger.warning("Unable to save theme preference (%s).", type(exc).__name__)
            try:
                tmp_path.unlink(missing_ok=True)
            except OSError:
                pass
            return False

    def apply_ttk_styles(self, style) -> None:
        """Configure ttk widget styles for the active theme palette."""
        p = self.get_palette()
        if "clam" in style.theme_names():
            style.theme_use("clam")

        style.configure("App.TFrame", background=p.bg_main)
        style.configure("Card.TFrame", background=p.bg_surface)
        style.configure(
            "HeaderTitle.TLabel",
            background=p.bg_main,
            foreground=p.fg_primary,
            font=("Segoe UI", 20, "bold"),
        )
        style.configure(
            "HeaderSub.TLabel",
            background=p.bg_main,
            foreground=p.fg_secondary,
            font=("Segoe UI", 10),
        )
        style.configure(
            "SectionTitle.TLabel",
            background=p.bg_surface,
            foreground=p.fg_primary,
            font=("Segoe UI", 11, "bold"),
        )
        style.configure(
            "Field.TLabel",
            background=p.bg_surface,
            foreground=p.fg_primary,
            font=("Segoe UI", 10),
        )
        style.configure(
            "Status.TLabel",
            background=p.bg_surface,
            foreground=p.fg_secondary,
            font=("Segoe UI", 9),
        )
        style.configure(
            "Footer.TLabel",
            background=p.bg_main,
            foreground=p.fg_secondary,
            font=("Segoe UI", 9),
        )
        style.configure(
            "Primary.TButton",
            background=p.accent,
            foreground="#FFFFFF",
            bordercolor=p.accent,
            font=("Segoe UI", 10, "bold"),
            padding=(12, 6),
        )
        style.map(
            "Primary.TButton",
            background=[("disabled", p.button_disabled_bg), ("active", p.accent_hover)],
            foreground=[("disabled", p.button_disabled_fg), ("active", "#FFFFFF")],
        )
        style.configure(
            "Secondary.TButton",
            background=p.button_bg,
            foreground=p.button_fg,
            bordercolor=p.border,
            font=("Segoe UI", 10),
            padding=(10, 6),
        )
        style.map(
            "Secondary.TButton",
            background=[("disabled", p.button_disabled_bg), ("active", p.button_hover)],
            foreground=[("disabled", p.button_disabled_fg), ("active", p.button_fg)],
        )
        style.configure(
            "Theme.TRadiobutton",
            background=p.bg_main,
            foreground=p.fg_primary,
            font=("Segoe UI", 9, "bold"),
            indicatorcolor=p.bg_surface,
        )
        style.map(
            "Theme.TRadiobutton",
            background=[("active", p.bg_main)],
            foreground=[("active", p.fg_primary)],
            indicatorcolor=[("selected", p.accent), ("!selected", p.bg_surface)],
        )
        style.configure(
            "TEntry",
            fieldbackground=p.entry_bg,
            foreground=p.entry_fg,
            bordercolor=p.entry_border,
            insertcolor=p.entry_fg,
        )
        style.configure(
            "TCombobox",
            fieldbackground=p.entry_bg,
            background=p.button_bg,
            foreground=p.entry_fg,
            arrowcolor=p.fg_primary,
            bordercolor=p.entry_border,
            selectbackground=p.table_select_bg,
            selectforeground=p.table_select_fg,
        )
        style.map(
            "TCombobox",
            fieldbackground=[("readonly", p.entry_bg)],
            foreground=[("readonly", p.entry_fg)],
            selectbackground=[("readonly", p.entry_bg)],
            selectforeground=[("readonly", p.entry_fg)],
        )
        style.configure(
            "Treeview",
            background=p.table_bg,
            foreground=p.table_fg,
            fieldbackground=p.table_bg,
            bordercolor=p.border,
            font=("Segoe UI", 9),
            rowheight=26,
        )
        style.map(
            "Treeview",
            background=[("selected", p.table_select_bg)],
            foreground=[("selected", p.table_select_fg)],
        )
        style.configure(
            "Treeview.Heading",
            background=p.table_heading_bg,
            foreground=p.table_heading_fg,
            bordercolor=p.border,
            font=("Segoe UI", 9, "bold"),
        )
        style.map(
            "Treeview.Heading",
            background=[("active", p.button_hover)],
        )
        style.configure(
            "Vertical.TScrollbar",
            background=p.button_bg,
            troughcolor=p.bg_subsurface,
            bordercolor=p.border,
            arrowcolor=p.fg_primary,
        )
