"""Unit tests for domain models and validation."""

import math
import unittest

from weather_app.models import CurrentWeather, DailyForecast, Location


class TestModelsValidation(unittest.TestCase):
    """Tests for coordinate and numeric field validation."""

    def test_valid_location(self) -> None:
        loc = Location(
            id=2988507,
            name="Paris",
            latitude=48.85341,
            longitude=2.3488,
            country="France",
            admin1="Île-de-France",
            timezone="Europe/Paris",
        )
        self.assertEqual(loc.name, "Paris")
        self.assertEqual(loc.display_label, "Paris — Île-de-France — France")

    def test_invalid_latitude_raises(self) -> None:
        with self.assertRaises(ValueError):
            Location(id=1, name="Invalid", latitude=95.0, longitude=0.0)
        with self.assertRaises(ValueError):
            Location(id=1, name="Invalid", latitude=-91.0, longitude=0.0)

    def test_invalid_longitude_raises(self) -> None:
        with self.assertRaises(ValueError):
            Location(id=1, name="Invalid", latitude=0.0, longitude=181.0)
        with self.assertRaises(ValueError):
            Location(id=1, name="Invalid", latitude=0.0, longitude=-180.5)

    def test_non_finite_coordinates_raise(self) -> None:
        with self.assertRaises(ValueError):
            Location(id=1, name="NaN", latitude=math.nan, longitude=0.0)
        with self.assertRaises(ValueError):
            Location(id=1, name="Inf", latitude=0.0, longitude=math.inf)

    def test_invalid_current_weather_numeric_fields(self) -> None:
        with self.assertRaises(ValueError):
            CurrentWeather(
                temperature="hot",  # type: ignore[arg-type]
                apparent_temperature=20.0,
                humidity=50.0,
                wind_speed=10.0,
                weather_code=0,
                observed_at="2026-06-06T12:00",
            )
        with self.assertRaises(ValueError):
            CurrentWeather(
                temperature=20.0,
                apparent_temperature=20.0,
                humidity=150.0,
                wind_speed=10.0,
                weather_code=0,
                observed_at="2026-06-06T12:00",
            )
        with self.assertRaises(ValueError):
            CurrentWeather(
                temperature=20.0,
                apparent_temperature=20.0,
                humidity=50.0,
                wind_speed=-5.0,
                weather_code=0,
                observed_at="2026-06-06T12:00",
            )

    def test_invalid_daily_forecast_fields(self) -> None:
        with self.assertRaises(ValueError):
            DailyForecast(date_str="06-06-2026", weather_code=0, temp_max=20.0, temp_min=10.0)
        with self.assertRaises(ValueError):
            DailyForecast(
                date_str="2026-06-06",
                weather_code=True,  # type: ignore[arg-type]
                temp_max=20.0,
                temp_min=10.0,
            )


if __name__ == "__main__":
    unittest.main()
