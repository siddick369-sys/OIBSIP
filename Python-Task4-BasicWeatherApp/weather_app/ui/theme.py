"""Light and Dark theme palettes and ttk styling for Basic Weather App."""

from __future__ import annotations

from dataclasses import dataclass
from tkinter import ttk


@dataclass(frozen=True, slots=True)
class ThemePalette:
    """Color tokens for a UI theme."""

    name: str
    bg: str
    surface: str
    surface_alt: str
    border: str
    fg: str
    fg_muted: str
    accent: str
    accent_hover: str
    accent_fg: str
    entry_bg: str
    entry_fg: str
    error_bg: str
    error_fg: str
    info_bg: str
    info_fg: str
    disabled_fg: str


LIGHT_PALETTE = ThemePalette(
    name="light",
    bg="#F1F5F9",
    surface="#FFFFFF",
    surface_alt="#E2E8F0",
    border="#CBD5E1",
    fg="#0F172A",
    fg_muted="#475569",
    accent="#2563EB",
    accent_hover="#1D4ED8",
    accent_fg="#FFFFFF",
    entry_bg="#FFFFFF",
    entry_fg="#0F172A",
    error_bg="#FEE2E2",
    error_fg="#991B1B",
    info_bg="#DBEAFE",
    info_fg="#1E40AF",
    disabled_fg="#94A3B8",
)

DARK_PALETTE = ThemePalette(
    name="dark",
    bg="#0F172A",
    surface="#1E293B",
    surface_alt="#334155",
    border="#475569",
    fg="#F8FAFC",
    fg_muted="#94A3B8",
    accent="#3B82F6",
    accent_hover="#60A5FA",
    accent_fg="#FFFFFF",
    entry_bg="#0F172A",
    entry_fg="#F8FAFC",
    error_bg="#450A0A",
    error_fg="#FCA5A5",
    info_bg="#172554",
    info_fg="#93C5FD",
    disabled_fg="#64748B",
)


def get_palette(theme_name: str) -> ThemePalette:
    """Return ThemePalette for 'light' or 'dark'."""
    return DARK_PALETTE if theme_name == "dark" else LIGHT_PALETTE


def apply_ttk_styles(style: ttk.Style, palette: ThemePalette) -> None:
    """Configure ttk widget styles using 'clam' for consistent cross-theme colors."""
    if "clam" in style.theme_names():
        style.theme_use("clam")

    style.configure("App.TFrame", background=palette.bg)
    style.configure(
        "Card.TFrame",
        background=palette.surface,
        borderwidth=1,
        relief="solid",
    )
    style.configure("Inner.TFrame", background=palette.surface)

    style.configure(
        "App.TLabel",
        background=palette.bg,
        foreground=palette.fg,
        font=("Segoe UI", 10),
    )
    style.configure(
        "Title.TLabel",
        background=palette.bg,
        foreground=palette.fg,
        font=("Segoe UI", 15, "bold"),
    )
    style.configure(
        "Muted.TLabel",
        background=palette.bg,
        foreground=palette.fg_muted,
        font=("Segoe UI", 9),
    )
    style.configure(
        "Card.TLabel",
        background=palette.surface,
        foreground=palette.fg,
        font=("Segoe UI", 10),
    )
    style.configure(
        "CardMuted.TLabel",
        background=palette.surface,
        foreground=palette.fg_muted,
        font=("Segoe UI", 9),
    )
    style.configure(
        "HeroTemp.TLabel",
        background=palette.surface,
        foreground=palette.fg,
        font=("Segoe UI", 40, "bold"),
    )
    style.configure(
        "HeroIcon.TLabel",
        background=palette.surface,
        foreground=palette.accent,
        font=("Segoe UI Symbol", 34),
    )
    style.configure(
        "DayIcon.TLabel",
        background=palette.surface,
        foreground=palette.accent,
        font=("Segoe UI Symbol", 18),
    )
    style.configure(
        "CardHeading.TLabel",
        background=palette.surface,
        foreground=palette.fg,
        font=("Segoe UI", 11, "bold"),
    )

    style.configure(
        "Accent.TButton",
        background=palette.accent,
        foreground=palette.accent_fg,
        font=("Segoe UI", 10, "bold"),
        padding=(12, 6),
        borderwidth=0,
    )
    style.map(
        "Accent.TButton",
        background=[("active", palette.accent_hover), ("disabled", palette.surface_alt)],
        foreground=[("disabled", palette.disabled_fg)],
    )

    style.configure(
        "Secondary.TButton",
        background=palette.surface_alt,
        foreground=palette.fg,
        font=("Segoe UI", 9),
        padding=(10, 5),
        borderwidth=0,
    )
    style.map(
        "Secondary.TButton",
        background=[("active", palette.border), ("disabled", palette.surface_alt)],
        foreground=[("disabled", palette.disabled_fg)],
    )

    style.configure(
        "Search.TEntry",
        fieldbackground=palette.entry_bg,
        foreground=palette.entry_fg,
        insertcolor=palette.fg,
        bordercolor=palette.border,
        padding=(8, 6),
    )
