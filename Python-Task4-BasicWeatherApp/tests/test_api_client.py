"""Offline unit tests for OpenMeteoClient using mocked requests.Session."""

import unittest
from unittest.mock import Mock

import requests

from weather_app.api_client import OpenMeteoClient
from weather_app.models import ApiResponseError, NetworkError


class TestOpenMeteoClient(unittest.TestCase):
    """Tests HTTP resilience, error mapping, and query construction."""

    def setUp(self) -> None:
        self.mock_session = Mock(spec=requests.Session)
        self.mock_session.headers = {}
        self.client = OpenMeteoClient(timeout=10.0, session=self.mock_session)

    def test_search_locations_valid(self) -> None:
        resp = Mock()
        resp.status_code = 200
        resp.json.return_value = {
            "results": [{"id": 1, "name": "Berlin", "latitude": 52.52, "longitude": 13.41}]
        }
        self.mock_session.get.return_value = resp

        results = self.client.search_locations("Berlin")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["name"], "Berlin")
        self.mock_session.get.assert_called_once()
        _, kwargs = self.mock_session.get.call_args
        self.assertEqual(kwargs["timeout"], 10.0)
        self.assertEqual(kwargs["params"]["name"], "Berlin")
        self.assertEqual(kwargs["params"]["count"], 5)

    def test_invalid_json_raises_api_response_error(self) -> None:
        resp = Mock()
        resp.status_code = 200
        resp.json.side_effect = ValueError("Expecting value")
        self.mock_session.get.return_value = resp

        with self.assertRaises(ApiResponseError):
            self.client.search_locations("Paris")

    def test_http_429_raises_rate_limit_error(self) -> None:
        resp = Mock()
        resp.status_code = 429
        self.mock_session.get.return_value = resp

        with self.assertRaises(ApiResponseError) as ctx:
            self.client.fetch_forecast(48.85, 2.35)
        self.assertIn("429", str(ctx.exception))

    def test_http_503_raises_api_response_error(self) -> None:
        resp = Mock()
        resp.status_code = 503
        self.mock_session.get.return_value = resp

        with self.assertRaises(ApiResponseError) as ctx:
            self.client.fetch_forecast(48.85, 2.35)
        self.assertIn("503", str(ctx.exception))

    def test_timeout_raises_network_error(self) -> None:
        self.mock_session.get.side_effect = requests.Timeout("Read timed out")

        with self.assertRaises(NetworkError) as ctx:
            self.client.fetch_forecast(48.85, 2.35)
        self.assertIn("timed out", str(ctx.exception).lower())

    def test_connection_error_raises_network_error(self) -> None:
        self.mock_session.get.side_effect = requests.ConnectionError("DNS failure")

        with self.assertRaises(NetworkError):
            self.client.search_locations("London")


if __name__ == "__main__":
    unittest.main()
