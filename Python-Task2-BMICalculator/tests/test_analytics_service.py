"""Unit tests for deterministic BMI analytics and time-window trends."""

from datetime import datetime, timezone
import unittest

from app.analytics_service import compute_profile_analytics
from app.history_service import BMIRecord


def _rec(record_id: int, user_id: int, bmi: float, category: str, iso_ts: str) -> BMIRecord:
    return BMIRecord(
        id=record_id,
        user_id=user_id,
        weight_kg=70.0,
        height_m=1.75,
        bmi=bmi,
        category=category,
        recorded_at=iso_ts,
    )


class TestAnalyticsService(unittest.TestCase):
    """Tests for summary stats, 7-day/30-day windows, boundaries, and empty states."""

    def test_empty_history(self) -> None:
        ref = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
        analytics = compute_profile_analytics([], reference_time=ref)
        self.assertEqual(analytics.measurement_count, 0)
        self.assertIsNone(analytics.latest_bmi)
        self.assertIsNone(analytics.average_bmi)
        self.assertIsNone(analytics.min_bmi)
        self.assertIsNone(analytics.max_bmi)
        self.assertFalse(analytics.trend_7d.has_sufficient_data)
        self.assertEqual(analytics.trend_7d.status_text, "Insufficient data")
        self.assertFalse(analytics.trend_30d.has_sufficient_data)
        self.assertEqual(analytics.trend_30d.status_text, "Insufficient data")

    def test_single_record_has_summary_but_insufficient_trends(self) -> None:
        ref = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
        records = [_rec(1, 1, 22.86, "Normal", "2026-12-20T10:00:00+00:00")]
        analytics = compute_profile_analytics(records, reference_time=ref)
        self.assertEqual(analytics.measurement_count, 1)
        self.assertEqual(analytics.latest_bmi, 22.86)
        self.assertEqual(analytics.average_bmi, 22.86)
        self.assertEqual(analytics.min_bmi, 22.86)
        self.assertEqual(analytics.max_bmi, 22.86)
        self.assertFalse(analytics.trend_7d.has_sufficient_data)
        self.assertFalse(analytics.trend_30d.has_sufficient_data)

    def test_multiple_records_chronological_average_min_max_and_trends(self) -> None:
        ref = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
        # Unsorted input order to verify chronological sorting
        records = [
            _rec(4, 1, 22.00, "Normal", "2026-12-19T12:00:00+00:00"),  # current 7d & 30d
            _rec(1, 1, 25.00, "Overweight", "2026-11-10T12:00:00+00:00"),  # prev 30d (40 days ago)
            _rec(3, 1, 23.00, "Normal", "2026-12-10T12:00:00+00:00"),  # prev 7d (10 days ago)
            _rec(2, 1, 24.00, "Normal", "2026-12-01T12:00:00+00:00"),  # in current 30d, older than 7d
        ]
        analytics = compute_profile_analytics(records, reference_time=ref)

        self.assertEqual(analytics.measurement_count, 4)
        self.assertEqual(analytics.latest_bmi, 22.00)
        self.assertEqual(analytics.average_bmi, 23.50)
        self.assertEqual(analytics.min_bmi, 22.00)
        self.assertEqual(analytics.max_bmi, 25.00)
        self.assertEqual([r.id for r in analytics.chronological_records], [1, 2, 3, 4])

        # 7d trend: 22.00 vs 23.00 -> -1.00 (-4.3%)
        self.assertTrue(analytics.trend_7d.has_sufficient_data)
        self.assertEqual(analytics.trend_7d.delta_bmi, -1.00)
        self.assertEqual(analytics.trend_7d.percent_change, -4.3)

        # 30d trend: 22.00 vs 25.00 -> -3.00 (-12.0%)
        self.assertTrue(analytics.trend_30d.has_sufficient_data)
        self.assertEqual(analytics.trend_30d.delta_bmi, -3.00)
        self.assertEqual(analytics.trend_30d.percent_change, -12.0)

    def test_exact_utc_window_boundary_behavior(self) -> None:
        ref = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
        # Exactly 7 days ago belongs to preceding window (current_start < dt <= ref_utc)
        records = [
            _rec(1, 1, 24.00, "Normal", "2026-12-13T12:00:00+00:00"),  # exactly ref - 7d -> prev 7d
            _rec(2, 1, 23.00, "Normal", "2026-12-20T12:00:00+00:00"),  # exactly ref -> current 7d
        ]
        analytics = compute_profile_analytics(records, reference_time=ref)
        self.assertTrue(analytics.trend_7d.has_sufficient_data)
        self.assertEqual(analytics.trend_7d.delta_bmi, -1.00)
        self.assertFalse(analytics.trend_30d.has_sufficient_data)

    def test_missing_comparison_window_returns_insufficient_data(self) -> None:
        ref = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
        # Both records in current 7d window, none in preceding 7d window
        records = [
            _rec(1, 1, 24.00, "Normal", "2026-12-18T10:00:00+00:00"),
            _rec(2, 1, 23.50, "Normal", "2026-12-19T10:00:00+00:00"),
        ]
        analytics = compute_profile_analytics(records, reference_time=ref)
        self.assertFalse(analytics.trend_7d.has_sufficient_data)
        self.assertEqual(analytics.trend_7d.status_text, "Insufficient data")


if __name__ == "__main__":
    unittest.main()
