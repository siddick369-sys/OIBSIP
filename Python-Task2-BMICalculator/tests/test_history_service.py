"""Unit and integration tests for HistoryService, chart series, and multi-user isolation."""

import tempfile
import unittest
from pathlib import Path

from app.bmi_calculator import calculate_bmi
from app.chart_service import build_bmi_trend_figure
from app.database import DatabaseManager, ForeignKeyViolationError
from app.history_service import HistoryService
from app.user_service import UserService


class TestHistoryAndIntegration(unittest.TestCase):
    """Tests covering measurement persistence, profile isolation, charts, and end-to-end flow."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_history.db"
        self.db = DatabaseManager(self.db_path)
        self.db.initialize()
        self.users = UserService(self.db)
        self.history = HistoryService(self.db)

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_multi_user_isolation_and_chart_generation(self) -> None:
        alice = self.users.create_user("Alice")
        bob = self.users.create_user("Bob")

        res_a1 = calculate_bmi(55.0, 1.70)
        res_a2 = calculate_bmi(57.0, 1.70)
        res_b1 = calculate_bmi(95.0, 1.75)

        self.history.record_measurement(alice.id, res_a1, recorded_at="2026-01-01T08:00:00+00:00")
        self.history.record_measurement(alice.id, res_a2, recorded_at="2026-01-01T18:00:00+00:00")
        self.history.record_measurement(bob.id, res_b1, recorded_at="2026-01-02T09:00:00+00:00")

        alice_hist = self.history.get_user_history(alice.id, descending=True)
        bob_hist = self.history.get_user_history(bob.id, descending=True)

        self.assertEqual(len(alice_hist), 2)
        self.assertEqual(len(bob_hist), 1)
        self.assertTrue(all(r.user_id == alice.id for r in alice_hist))
        self.assertTrue(all(r.user_id == bob.id for r in bob_hist))
        self.assertEqual(bob_hist[0].category, "Obese")

        # Chronological chart series for Alice (oldest first)
        alice_series = self.history.get_chart_series(alice.id)
        self.assertEqual([r.weight_kg for r in alice_series], [55.0, 57.0])

        fig_alice = build_bmi_trend_figure(alice.name, alice_series)
        fig_bob = build_bmi_trend_figure(bob.name, self.history.get_chart_series(bob.id))
        fig_empty = build_bmi_trend_figure("EmptyUser", [])

        self.assertEqual(len(fig_alice.axes[0].lines), 4)  # 3 thresholds + 1 data line
        self.assertEqual(len(fig_bob.axes[0].lines), 4)
        self.assertEqual(len(fig_empty.axes[0].lines), 0)

    def test_recording_for_missing_user_raises_fk_error(self) -> None:
        res = calculate_bmi(70.0, 1.75)
        with self.assertRaises(ForeignKeyViolationError):
            self.history.record_measurement(999, res)

    def test_end_to_end_persistence_after_reopening_database(self) -> None:
        u1 = self.users.create_user("Claire")
        u2 = self.users.create_user("David")

        self.history.record_measurement(u1.id, calculate_bmi(62.0, 1.68))
        self.history.record_measurement(u2.id, calculate_bmi(82.0, 1.80))

        # Simulate closing and reopening the application
        reopened_db = DatabaseManager(self.db_path)
        reopened_users = UserService(reopened_db)
        reopened_history = HistoryService(reopened_db)

        loaded_users = reopened_users.list_users()
        self.assertEqual([u.name for u in loaded_users], ["Claire", "David"])

        claire_records = reopened_history.get_user_history(u1.id)
        david_records = reopened_history.get_user_history(u2.id)
        self.assertEqual(len(claire_records), 1)
        self.assertEqual(len(david_records), 1)
        self.assertEqual(claire_records[0].bmi, 21.97)
        self.assertEqual(david_records[0].bmi, 25.31)


if __name__ == "__main__":
    unittest.main()
