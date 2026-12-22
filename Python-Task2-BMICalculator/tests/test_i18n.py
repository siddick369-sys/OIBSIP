"""Unit tests for bilingual i18n translations and localized CSV/PDF exports."""

import csv
import tempfile
import unittest
from pathlib import Path

from app.bmi_calculator import calculate_bmi
from app.database import DatabaseManager
from app.export_service import export_profile_csv, export_profile_pdf
from app.history_service import HistoryService
from app.i18n import (
    DEFAULT_LANGUAGE,
    SUPPORTED_LANGUAGES,
    TRANSLATIONS,
    TranslationManager,
)
from app.user_service import UserService


class TestI18nAndLocalizedExports(unittest.TestCase):
    """Verify translation completeness, fallbacks, and bilingual exports."""

    def test_supported_languages_and_complete_matching_keys(self) -> None:
        self.assertEqual(DEFAULT_LANGUAGE, "fr")
        self.assertEqual(SUPPORTED_LANGUAGES, ("fr", "en"))
        fr_keys = set(TRANSLATIONS["fr"].keys())
        en_keys = set(TRANSLATIONS["en"].keys())
        self.assertEqual(fr_keys, en_keys)
        for lang in SUPPORTED_LANGUAGES:
            for key, value in TRANSLATIONS[lang].items():
                self.assertIsInstance(value, str)
                self.assertTrue(value.strip(), f"Empty translation for {lang}.{key}")

    def test_category_translations_and_fallback(self) -> None:
        tm = TranslationManager()
        self.assertEqual(tm.get_language(), "fr")
        self.assertEqual(tm.translate_category("Obese"), "Obésité")
        self.assertEqual(tm.translate_category("Underweight"), "Insuffisance pondérale")
        self.assertEqual(tm.translate_category("Normal"), "Corpulence normale")
        self.assertEqual(tm.translate_category("Overweight"), "Surpoids")

        tm.set_language("en", persist=False)
        self.assertEqual(tm.translate_category("Obese"), "Obese")
        self.assertEqual(tm.translate_category("Underweight"), "Underweight")

        # Unknown language falls back safely to default ('fr')
        tm.set_language("es", persist=False)
        self.assertEqual(tm.get_language(), "fr")
        # Unknown key returns key itself
        self.assertEqual(tm.t("nonexistent_key_xyz"), "nonexistent_key_xyz")

    def test_csv_and_pdf_exports_localized_in_fr_and_en(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            db = DatabaseManager(root / "test.db")
            db.initialize()
            user_svc = UserService(db)
            hist_svc = HistoryService(db)
            user = user_svc.create_user("Alice")
            hist_svc.record_measurement(user.id, calculate_bmi(68.5, 1.75))
            records = hist_svc.get_user_history(user.id)

            tm = TranslationManager(root / "settings.json")
            tm.set_language("fr", persist=False)
            csv_fr = root / "alice_fr.csv"
            pdf_fr = root / "alice_fr.pdf"
            export_profile_csv(user, records, csv_fr, "kg", "m", i18n=tm)
            export_profile_pdf(user, records, pdf_fr, "kg", "m", i18n=tm)

            with csv_fr.open("r", encoding="utf-8-sig", newline="") as fh:
                rows_fr = list(csv.reader(fh))
            self.assertEqual(rows_fr[0][0], "ID")
            self.assertIn("Poids", rows_fr[0][2])
            self.assertIn("Catégorie", rows_fr[0][5])
            self.assertTrue(pdf_fr.exists())
            self.assertGreater(pdf_fr.stat().st_size, 1000)

            tm.set_language("en", persist=False)
            csv_en = root / "alice_en.csv"
            pdf_en = root / "alice_en.pdf"
            export_profile_csv(user, records, csv_en, "kg", "m", i18n=tm)
            export_profile_pdf(user, records, pdf_en, "kg", "m", i18n=tm)

            with csv_en.open("r", encoding="utf-8-sig", newline="") as fh:
                rows_en = list(csv.reader(fh))
            self.assertIn("Weight", rows_en[0][2])
            self.assertIn("Category", rows_en[0][5])
            self.assertTrue(pdf_en.exists())
            self.assertGreater(pdf_en.stat().st_size, 1000)
