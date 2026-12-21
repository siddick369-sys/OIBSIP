"""Unit and integration tests for CSV and PDF export services."""

import csv
import re
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from app.bmi_calculator import calculate_bmi
from app.database import DatabaseManager
from app.export_service import (
    EmptyHistoryExportError,
    ExportError,
    export_profile_csv,
    export_profile_pdf,
)
from app.history_service import HistoryService
from app.user_service import UserService


class TestExportService(unittest.TestCase):
    """Tests covering CSV and PDF export correctness, units, isolation, and pagination."""

    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp_dir.name)
        self.db_path = self.root / "test_export.db"
        self.db = DatabaseManager(self.db_path)
        self.db.initialize()
        self.users = UserService(self.db)
        self.history = HistoryService(self.db)

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_csv_export_utf8_bom_chronological_and_special_chars(self) -> None:
        alice = self.users.create_user('Élise, "Dupont"')
        bob = self.users.create_user("Bob")

        self.history.record_measurement(
            alice.id, calculate_bmi(72.0, 1.75), recorded_at="2026-12-10T09:00:00+00:00"
        )
        self.history.record_measurement(
            alice.id, calculate_bmi(70.0, 1.75), recorded_at="2026-12-01T09:00:00+00:00"
        )
        self.history.record_measurement(
            bob.id, calculate_bmi(105.0, 1.80), recorded_at="2026-12-15T09:00:00+00:00"
        )

        alice_records = self.history.get_chart_series(alice.id)
        out_csv = self.root / "alice_export.csv"
        export_profile_csv(alice, alice_records, out_csv, weight_unit="kg", height_unit="m")

        raw_bytes = out_csv.read_bytes()
        self.assertTrue(raw_bytes.startswith(b"\xef\xbb\xbf"))

        with out_csv.open("r", encoding="utf-8-sig", newline="") as handle:
            rows = list(csv.reader(handle))

        self.assertEqual(len(rows), 3)
        self.assertEqual(rows[0][2], "Weight (kg)")
        self.assertEqual(rows[0][3], "Height (m)")
        # Chronological order: Dec 1 then Dec 10
        self.assertTrue(rows[1][1].startswith("2026-12-01"))
        self.assertTrue(rows[2][1].startswith("2026-12-10"))
        self.assertEqual(rows[1][4], "22.86")
        self.assertEqual(rows[2][4], "23.51")

        # Database untouched
        self.assertEqual(len(self.history.get_user_history(alice.id)), 2)
        self.assertEqual(len(self.history.get_user_history(bob.id)), 1)

    def test_csv_export_converts_lb_cm_and_in(self) -> None:
        alice = self.users.create_user("Alice")
        self.history.record_measurement(
            alice.id, calculate_bmi(70.0, 1.75), recorded_at="2026-12-20T10:00:00+00:00"
        )
        records = self.history.get_chart_series(alice.id)

        out_cm = self.root / "alice_lb_cm.csv"
        export_profile_csv(alice, records, out_cm, weight_unit="lb", height_unit="cm")
        with out_cm.open("r", encoding="utf-8-sig", newline="") as handle:
            rows = list(csv.reader(handle))
        self.assertEqual(rows[0][2], "Weight (lb)")
        self.assertEqual(rows[0][3], "Height (cm)")
        self.assertEqual(rows[1][2], "154.32")
        self.assertEqual(rows[1][3], "175.00")

        out_in = self.root / "alice_lb_in.csv"
        export_profile_csv(alice, records, out_in, weight_unit="lb", height_unit="in")
        with out_in.open("r", encoding="utf-8-sig", newline="") as handle:
            rows_in = list(csv.reader(handle))
        self.assertEqual(rows_in[0][3], "Height (in)")
        self.assertEqual(rows_in[1][3], "68.90")

    def test_empty_history_rejected_for_csv_and_pdf(self) -> None:
        alice = self.users.create_user("Alice")
        with self.assertRaises(EmptyHistoryExportError):
            export_profile_csv(alice, [], self.root / "empty.csv")
        with self.assertRaises(EmptyHistoryExportError):
            export_profile_pdf(alice, [], self.root / "empty.pdf")

    def test_profile_isolation_enforced_for_csv_and_pdf(self) -> None:
        alice = self.users.create_user("Alice")
        bob = self.users.create_user("Bob")
        self.history.record_measurement(bob.id, calculate_bmi(95.0, 1.75))
        bob_records = self.history.get_chart_series(bob.id)

        with self.assertRaises(ExportError):
            export_profile_csv(alice, bob_records, self.root / "leak.csv")
        with self.assertRaises(ExportError):
            export_profile_pdf(alice, bob_records, self.root / "leak.pdf")

    def test_pdf_single_record_and_large_pagination(self) -> None:
        alice = self.users.create_user("Alice")
        self.history.record_measurement(
            alice.id, calculate_bmi(68.5, 1.75), recorded_at="2026-12-20T10:00:00+00:00"
        )
        single_pdf = self.root / "alice_single.pdf"
        export_profile_pdf(
            alice,
            self.history.get_chart_series(alice.id),
            single_pdf,
            weight_unit="lb",
            height_unit="in",
            generated_at=datetime(2026, 12, 20, 12, 0, tzinfo=timezone.utc),
        )
        data_single = single_pdf.read_bytes()
        self.assertTrue(data_single.startswith(b"%PDF-"))
        self.assertIn(b"%%EOF", data_single[-64:])
        # 1 summary page + 1 history page = 2 pages
        page_count_single = len(re.findall(rb"/Type\s*/Page\b", data_single))
        self.assertEqual(page_count_single, 2)

        # Large history (60 records -> 1 summary + 3 history pages = 4 pages)
        bob = self.users.create_user("Bob")
        for i in range(60):
            self.history.record_measurement(
                bob.id,
                calculate_bmi(80.0 + (i % 5), 1.80),
                recorded_at=f"2026-10-{(i % 28) + 1:02d}T10:{i % 60:02d}:00+00:00",
            )
        large_pdf = self.root / "bob_large.pdf"
        export_profile_pdf(bob, self.history.get_chart_series(bob.id), large_pdf)
        data_large = large_pdf.read_bytes()
        self.assertTrue(data_large.startswith(b"%PDF-"))
        page_count_large = len(re.findall(rb"/Type\s*/Page\b", data_large))
        self.assertEqual(page_count_large, 4)

        # Database untouched
        self.assertEqual(len(self.history.get_user_history(alice.id)), 1)
        self.assertEqual(len(self.history.get_user_history(bob.id)), 60)

    def test_pdf_and_csv_write_error_raises_export_error(self) -> None:
        alice = self.users.create_user("Alice")
        self.history.record_measurement(alice.id, calculate_bmi(68.5, 1.75))
        records = self.history.get_chart_series(alice.id)

        # Directory path cannot be opened as a file -> OSError -> ExportError
        with self.assertRaises(ExportError):
            export_profile_csv(alice, records, self.root)
        with self.assertRaises(ExportError):
            export_profile_pdf(alice, records, self.root)


if __name__ == "__main__":
    unittest.main()
