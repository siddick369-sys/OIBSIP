"""Unit tests for WMO weather code mappings."""

import unittest

from weather_app.weather_codes import all_supported_codes, get_weather_code_info


class TestWeatherCodes(unittest.TestCase):
    """Tests known WMO codes and unknown fallback behavior."""

    def test_known_wmo_codes(self) -> None:
        for code in (0, 1, 2, 3, 45, 51, 61, 71, 80, 95, 99):
            info = get_weather_code_info(code)
            self.assertEqual(info.code, code)
            self.assertNotEqual(info.category, "unknown")
            self.assertTrue(info.description("en"))
            self.assertTrue(info.description("fr"))
            self.assertTrue(info.indicator)

    def test_all_documented_codes_count(self) -> None:
        codes = all_supported_codes()
        self.assertGreaterEqual(len(codes), 28)

    def test_unknown_wmo_code_fallback(self) -> None:
        info = get_weather_code_info(999)
        self.assertEqual(info.code, 999)
        self.assertEqual(info.category, "unknown")
        self.assertIn("999", info.description("en"))
        self.assertIn("999", info.description("fr"))


if __name__ == "__main__":
    unittest.main()
