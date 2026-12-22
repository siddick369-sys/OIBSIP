"""Unit tests for P7 branding assets, icon, and splash screen."""

from pathlib import Path
import sys
import tkinter as tk
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.branding import SplashScreen, get_branding_dir, get_icon_path, get_logo_path
from password_generator.themes import DARK_PALETTE, LIGHT_PALETTE, THEME_DARK, THEME_LIGHT


class TestBranding(unittest.TestCase):
    """Tests for branding assets and non-blocking splash screen."""

    def test_branding_assets_exist(self) -> None:
        bdir = get_branding_dir()
        self.assertTrue(bdir.exists())
        for name in ("logo.png", "logo_light.png", "logo_dark.png", "logo.ico"):
            self.assertTrue((bdir / name).exists(), f"Missing {name}")
        self.assertTrue(get_icon_path().exists())
        self.assertTrue(get_logo_path(THEME_LIGHT).exists())
        self.assertTrue(get_logo_path(THEME_DARK).exists())

    def test_splash_screen_light_and_dark_clean_close(self) -> None:
        root = tk.Tk()
        root.withdraw()
        try:
            for palette in (LIGHT_PALETTE, DARK_PALETTE):
                splash = SplashScreen(
                    root, title="Random Password Generator 2.0", palette=palette, duration_ms=5000
                )
                self.assertTrue(splash.window.winfo_exists())
                splash.close()
                self.assertFalse(splash.window.winfo_exists())
        finally:
            if root.winfo_exists():
                root.destroy()


if __name__ == "__main__":
    unittest.main()
