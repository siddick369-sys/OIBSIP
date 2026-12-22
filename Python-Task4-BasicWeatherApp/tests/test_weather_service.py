"""Offline unit tests for WeatherService."""

import unittest
from unittest.mock import Mock

from weather_app.models import ApiResponseError, CityNotFoundError, Location
from weather_app.weather_service import WeatherService


def _valid_forecast_payload() -> dict:
    return {
        "latitude": 52.52,
        "longitude": 13.41,
        "utc_offset_seconds": 7200,
        "timezone": "Europe/Berlin",
        "timezone_abbreviation": "CEST",
        "current": {
            "time": "2026-06-06T12:00",
            "temperature_2m": 19.5,
            "relative_humidity_2m": 48,
            "apparent_temperature": 19.1,
            "weather_code": 3,
            "wind_speed_10m": 12.4,
        },
        "daily": {
            "time": ["2026-06-06", "2026-06-07", "2026-06-08", "2026-06-09", "2026-06-10"],
            "weather_code": [3, 1, 61, 2, 0],
            "temperature_2m_max": [21.2, 23.5, 19.0, 20.4, 24.1],
            "temperature_2m_min": [11.1, 12.4, 10.8, 11.5, 13.0],
        },
    }


class TestWeatherService(unittest.TestCase):
    """Tests geocoding, disambiguation, forecast parsing, and incomplete payloads."""

    def setUp(self) -> None:
        self.mock_client = Mock()
        self.service = WeatherService(client=self.mock_client)
        self.berlin = Location(
            id=2950159,
            name="Berlin",
            latitude=52.52437,
            longitude=13.41053,
            country="Germany",
            admin1="State of Berlin",
            timezone="Europe/Berlin",
        )

    def test_search_city_valid_single_result(self) -> None:
        self.mock_client.search_locations.return_value = [
            {
                "id": 2950159,
                "name": "Berlin",
                "latitude": 52.52437,
                "longitude": 13.41053,
                "country": "Germany",
                "admin1": "State of Berlin",
                "timezone": "Europe/Berlin",
            }
        ]
        results = self.service.search_city("Berlin")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0].name, "Berlin")
        self.assertAlmostEqual(results[0].latitude, 52.52437)

    def test_search_city_unknown_raises_city_not_found(self) -> None:
        self.mock_client.search_locations.return_value = []
        with self.assertRaises(CityNotFoundError):
            self.service.search_city("AtlantisNowhereCity")

    def test_search_city_multiple_results_preserved(self) -> None:
        self.mock_client.search_locations.return_value = [
            {"id": 1, "name": "Paris", "latitude": 48.85, "longitude": 2.35, "country": "France", "admin1": "Île-de-France"},
            {"id": 2, "name": "Paris", "latitude": 33.66, "longitude": -95.55, "country": "United States", "admin1": "Texas"},
            {"id": 3, "name": "Paris", "latitude": 43.20, "longitude": -80.38, "country": "Canada", "admin1": "Ontario"},
        ]
        results = self.service.search_city("Paris")
        self.assertEqual(len(results), 3)
        self.assertEqual([r.country for r in results], ["France", "United States", "Canada"])

    def test_get_weather_complete_report(self) -> None:
        self.mock_client.fetch_forecast.return_value = _valid_forecast_payload()
        report = self.service.get_weather(self.berlin)

        self.assertEqual(report.location.name, "Berlin")
        self.assertAlmostEqual(report.current.temperature, 19.5)
        self.assertAlmostEqual(report.current.apparent_temperature, 19.1)
        self.assertEqual(report.current.humidity, 48.0)
        self.assertAlmostEqual(report.current.wind_speed, 12.4)
        self.assertEqual(report.current.weather_code, 3)
        self.assertEqual(len(report.daily_forecasts), 5)
        self.assertEqual(report.timezone, "Europe/Berlin")
        self.assertEqual(report.timezone_abbreviation, "CEST")

    def test_get_weather_incomplete_current_raises(self) -> None:
        payload = _valid_forecast_payload()
        del payload["current"]["relative_humidity_2m"]
        self.mock_client.fetch_forecast.return_value = payload

        with self.assertRaises(ApiResponseError):
            self.service.get_weather(self.berlin)

    def test_get_weather_inconsistent_daily_arrays_raises(self) -> None:
        payload = _valid_forecast_payload()
        payload["daily"]["temperature_2m_min"] = [11.1, 12.4]
        self.mock_client.fetch_forecast.return_value = payload

        with self.assertRaises(ApiResponseError):
            self.service.get_weather(self.berlin)

    def test_get_weather_fewer_than_five_days_raises(self) -> None:
        payload = _valid_forecast_payload()
        for key in ("time", "weather_code", "temperature_2m_max", "temperature_2m_min"):
            payload["daily"][key] = payload["daily"][key][:3]
        self.mock_client.fetch_forecast.return_value = payload

        with self.assertRaises(ApiResponseError):
            self.service.get_weather(self.berlin)


if __name__ == "__main__":
    unittest.main()
