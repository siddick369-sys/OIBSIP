"""Light and Dark theme palettes for the Tkinter UI."""

from __future__ import annotations

from dataclasses import dataclass

THEME_LIGHT = "light"
THEME_DARK = "dark"
DEFAULT_THEME = THEME_LIGHT
THEME_CHOICES: tuple[str, ...] = (THEME_LIGHT, THEME_DARK)


@dataclass(frozen=True)
class ThemePalette:
    """Coherent color palette applied across all application screens and dialogs."""

    name: str
    bg: str
    card_bg: str
    border: str
    text: str
    muted: str
    error: str
    primary_bg: str
    primary_fg: str
    primary_active: str
    button_bg: str
    button_fg: str
    button_active: str
    entry_bg: str
    entry_fg: str
    entry_readonly_bg: str
    bar_trough: str
    strength_weak: str
    strength_medium: str
    strength_strong: str
    strength_very_strong: str


LIGHT_PALETTE = ThemePalette(
    name=THEME_LIGHT,
    bg="#F5F7FA",
    card_bg="#FFFFFF",
    border="#CBD5E1",
    text="#0F172A",
    muted="#475569",
    error="#DC2626",
    primary_bg="#2563EB",
    primary_fg="#FFFFFF",
    primary_active="#1D4ED8",
    button_bg="#E2E8F0",
    button_fg="#0F172A",
    button_active="#CBD5E1",
    entry_bg="#FFFFFF",
    entry_fg="#0F172A",
    entry_readonly_bg="#F1F5F9",
    bar_trough="#E2E8F0",
    strength_weak="#DC2626",
    strength_medium="#D97706",
    strength_strong="#2563EB",
    strength_very_strong="#16A34A",
)

DARK_PALETTE = ThemePalette(
    name=THEME_DARK,
    bg="#0F172A",
    card_bg="#1E293B",
    border="#334155",
    text="#F1F5F9",
    muted="#94A3B8",
    error="#F87171",
    primary_bg="#3B82F6",
    primary_fg="#FFFFFF",
    primary_active="#2563EB",
    button_bg="#334155",
    button_fg="#F1F5F9",
    button_active="#475569",
    entry_bg="#0F172A",
    entry_fg="#F8FAFC",
    entry_readonly_bg="#0F172A",
    bar_trough="#334155",
    strength_weak="#F87171",
    strength_medium="#FBBF24",
    strength_strong="#60A5FA",
    strength_very_strong="#4ADE80",
)

_PALETTES: dict[str, ThemePalette] = {
    THEME_LIGHT: LIGHT_PALETTE,
    THEME_DARK: DARK_PALETTE,
}


def normalize_theme(theme_name: object) -> str:
    """Return a valid theme identifier, defaulting to Light."""
    if isinstance(theme_name, str):
        candidate = theme_name.strip().lower()
        if candidate in _PALETTES:
            return candidate
    return DEFAULT_THEME


def get_palette(theme_name: str) -> ThemePalette:
    """Return the ThemePalette corresponding to theme_name."""
    return _PALETTES[normalize_theme(theme_name)]
