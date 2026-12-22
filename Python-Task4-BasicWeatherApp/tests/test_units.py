"""Unit tests for temperature and wind speed conversions."""

import unittest

from weather_app.units import (
    TEMP_CELSIUS,
    TEMP_FAHRENHEIT,
    WIND_KMH,
    WIND_MPH,
    celsius_to_fahrenheit,
    convert_temperature,
    convert_wind_speed,
    fahrenheit_to_celsius,
    format_temperature,
    format_wind_speed,
    kmh_to_mph,
    mph_to_kmh,
)


class TestUnits(unittest.TestCase):
    """Tests deterministic unit conversions with numeric tolerance."""

    def test_celsius_to_fahrenheit_and_back(self) -> None:
        self.assertAlmostEqual(celsius_to_fahrenheit(0.0), 32.0, places=6)
        self.assertAlmostEqual(celsius_to_fahrenheit(100.0), 212.0, places=6)
        self.assertAlmostEqual(celsius_to_fahrenheit(-40.0), -40.0, places=6)
        self.assertAlmostEqual(fahrenheit_to_celsius(68.0), 20.0, places=6)
        self.assertAlmostEqual(
            convert_temperature(25.0, TEMP_CELSIUS, TEMP_FAHRENHEIT), 77.0, places=6
        )

    def test_kmh_to_mph_and_back(self) -> None:
        mph = kmh_to_mph(100.0)
        self.assertAlmostEqual(mph, 62.137119, places=4)
        self.assertAlmostEqual(mph_to_kmh(mph), 100.0, places=6)
        self.assertAlmostEqual(
            convert_wind_speed(50.0, WIND_KMH, WIND_MPH), 31.06856, places=4
        )

    def test_formatting(self) -> None:
        self.assertEqual(format_temperature(21.54, TEMP_CELSIUS), "21.5°C")
        self.assertEqual(format_temperature(70.77, TEMP_FAHRENHEIT), "70.8°F")
        self.assertEqual(format_wind_speed(15.0, WIND_KMH), "15.0 km/h")
        self.assertEqual(format_wind_speed(9.32, WIND_MPH), "9.3 mph")


if __name__ == "__main__":
    unittest.main()
