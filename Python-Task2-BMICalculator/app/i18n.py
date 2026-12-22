"""Bilingual internationalization (French / English) and preference persistence."""

from __future__ import annotations

from pathlib import Path

from app.app_paths import get_default_settings_path
from app.settings_store import load_settings_dict, update_setting

SUPPORTED_LANGUAGES: tuple[str, ...] = ("fr", "en")
DEFAULT_LANGUAGE = "fr"

LANGUAGE_LABELS: dict[str, str] = {
    "fr": "Français",
    "en": "English",
}

TRANSLATIONS: dict[str, dict[str, str]] = {
    "fr": {
        "app_title": "BMI Calculator 2.0",
        "header_title": "BMI Calculator 2.0",
        "header_subtitle": "Calculez votre IMC, gérez vos profils locaux et suivez votre évolution",
        "language_label": "Langue :",
        "appearance_label": "Thème :",
        "theme_light": "Clair",
        "theme_dark": "Sombre",
        "info_privacy_btn": "Infos & Confidentialité",
        "profile_section": "Profil utilisateur",
        "select_profile": "Sélectionner un profil :",
        "active_profile_none": "Profil actif : Aucun (créez un profil pour enregistrer)",
        "active_profile": "Profil actif : {name}",
        "create_profile": "Créer un nouveau profil :",
        "add_profile_btn": "Ajouter",
        "measurement_section": "Mesure IMC",
        "weight_label": "Poids :",
        "height_label": "Taille :",
        "calculate_btn": "Calculer l'IMC",
        "clear_btn": "Effacer",
        "result_section": "Résultat",
        "result_none": "Aucun calcul effectué",
        "result_prompt": "Saisissez le poids et la taille, puis cliquez sur Calculer l'IMC.",
        "result_calc_only": "Calculé uniquement. Créez ou sélectionnez un profil pour enregistrer.",
        "result_saved": "Enregistré dans l'historique de {name}.",
        "result_save_failed": "Impossible d'enregistrer la mesure dans la base de données.",
        "cat_Underweight": "Insuffisance pondérale",
        "cat_Normal": "Corpulence normale",
        "cat_Overweight": "Surpoids",
        "cat_Obese": "Obésité",
        "desc_Underweight": "IMC inférieur à 18,5 (insuffisance pondérale).",
        "desc_Normal": "IMC entre 18,5 et 24,9 (corpulence normale).",
        "desc_Overweight": "IMC entre 25,0 et 29,9 (surpoids).",
        "desc_Obese": "IMC supérieur ou égal à 30,0 (obésité).",
        "data_mgmt_section": "Gestion des données",
        "backup_btn": "Sauvegarder",
        "restore_btn": "Restaurer",
        "analytics_section": "Synthèse analytique",
        "kpi_current_bmi": "IMC actuel",
        "kpi_average_bmi": "IMC moyen",
        "kpi_min_max_bmi": "IMC Min / Max",
        "kpi_measurements": "Mesures",
        "kpi_trend_7d": "Tendance 7 jours",
        "kpi_trend_30d": "Tendance 30 jours",
        "insufficient_data": "Données insuffisantes",
        "history_section": "Historique des mesures",
        "export_csv_btn": "Exporter CSV",
        "export_pdf_btn": "Exporter PDF",
        "col_date": "Date & Heure",
        "col_weight": "Poids ({unit})",
        "col_height": "Taille ({unit})",
        "col_bmi": "IMC",
        "col_category": "Catégorie",
        "chart_section": "Évolution de l'IMC",
        "refresh_chart_btn": "Actualiser",
        "chart_title_empty": "Évolution de l'IMC",
        "chart_title_user": "Évolution de l'IMC — {name}",
        "chart_msg_no_profile": "Aucun profil sélectionné.\nCréez ou sélectionnez un profil pour suivre votre IMC.",
        "chart_msg_no_history": "Aucun historique IMC pour {name}.\nCalculez et enregistrez une mesure pour tracer la courbe.",
        "chart_ylabel": "IMC (kg/m²)",
        "chart_leg_under": "Insuffisance (<18.5)",
        "chart_leg_over": "Surpoids (25.0)",
        "chart_leg_obese": "Obésité (30.0)",
        "chart_leg_recorded": "IMC enregistré",
        "footer_disclaimer": (
            "Note : Les seuils IMC adultes sont des indicateurs généraux de dépistage (non un diagnostic médical ; "
            "non adaptés aux enfants, femmes enceintes ou athlètes musclés). Les profils locaux ne sont ni authentifiés ni chiffrés."
        ),
        "info_modal_title": "Informations IMC & Confidentialité",
        "info_modal_body": (
            "Informations médicales :\n"
            "• Les seuils IMC adultes (<18,5 ; 18,5–24,9 ; 25,0–29,9 ; ≥30,0) sont des repères généraux de dépistage.\n"
            "• Ils ne sont pas conçus pour interpréter l'IMC des enfants ou des adolescents.\n"
            "• Ils peuvent ne pas refléter la composition corporelle des athlètes très musclés.\n"
            "• La grossesse nécessite une interprétation clinique spécifique.\n"
            "• L'IMC seul ne constitue jamais un diagnostic médical.\n\n"
            "Confidentialité & Stockage local :\n"
            "• Les profils sont des étiquettes locales, sans authentification ni mot de passe.\n"
            "• Les mesures sont stockées localement dans une base SQLite non chiffrée.\n"
            "• Toute personne ayant accès à cet ordinateur ou au fichier peut consulter ces données."
        ),
        "dlg_db_error": "Erreur base de données",
        "dlg_profile_error": "Erreur de profil",
        "dlg_invalid_input": "Saisie invalide",
        "dlg_no_profile_title": "Aucun profil sélectionné",
        "dlg_no_profile_msg": "Veuillez sélectionner ou créer un profil avant d'exporter.",
        "dlg_no_measures_title": "Aucune mesure",
        "dlg_no_measures_msg": "Aucune mesure IMC enregistrée pour « {name} » à exporter.",
        "dlg_export_csv_title": "Exporter l'historique IMC (CSV)",
        "dlg_export_pdf_title": "Exporter le rapport IMC (PDF)",
        "dlg_export_unavail": "Export impossible",
        "dlg_export_error": "Erreur d'export",
        "dlg_export_ok_title": "Export réussi",
        "dlg_export_ok_msg": "Rapport {fmt} exporté avec succès pour {name} vers :\n{path}",
        "dlg_nothing_backup_title": "Aucune donnée à sauvegarder",
        "dlg_nothing_backup_msg": "Aucun profil ni aucune mesure IMC à sauvegarder pour le moment.",
        "dlg_backup_save_title": "Sauvegarder les données BMI Calculator",
        "dlg_backup_error": "Erreur de sauvegarde",
        "dlg_backup_ok_title": "Sauvegarde réussie",
        "dlg_backup_ok_msg": (
            "Sauvegarde portable créée avec succès.\n\n"
            "Fichier : {path}\n"
            "Profils : {profiles}\n"
            "Mesures : {records}\n"
            "SHA-256 : {sha}..."
        ),
        "dlg_restore_select_title": "Sélectionner une sauvegarde BMI Calculator à restaurer",
        "dlg_restore_invalid": "Sauvegarde invalide",
        "dlg_restore_confirm_title": "Confirmer la restauration de la base",
        "dlg_restore_confirm_msg": (
            "Fichier de sauvegarde : {filename}\n"
            "Profils détectés : {profiles}\n"
            "Nombre total de mesures : {records}\n"
            "Date de sauvegarde : {ts}\n\n"
            "ATTENTION : Cette restauration remplacera vos données locales actuelles\n"
            "(une sauvegarde de sécurité automatique sera créée au préalable).\n\n"
            "Voulez-vous continuer ?"
        ),
        "dlg_restore_failed": "Échec de la restauration",
        "dlg_restore_ok_title": "Restauration réussie",
        "dlg_restore_ok_msg": (
            "Base de données restaurée avec succès.\n\n"
            "Profils restaurés : {profiles}\n"
            "Mesures restaurées : {records}"
        ),
        "splash_subtitle": "Personal BMI Tracking",
        "splash_loading": "Chargement de l'application...",
        "csv_headers": "ID,Date & Heure (UTC),Poids ({w_unit}),Taille ({h_unit}),IMC,Catégorie,Unité Poids,Unité Taille",
        "pdf_title": "Rapport Santé IMC",
        "pdf_profile": "Profil : {name}",
        "pdf_generated": "Généré le : {ts} UTC",
        "pdf_period": "Période : {start} au {end}",
        "pdf_summary": "Résumé statistique",
        "pdf_min_bmi": "IMC minimum",
        "pdf_max_bmi": "IMC maximum",
        "pdf_history_title": "Rapport Santé IMC — Historique des mesures ({name})",
        "pdf_disclaimer_title": "Avertissement médical",
        "pdf_disclaimer_body": (
            "Le BMI est un indicateur général de dépistage basé sur le poids et la taille. "
            "Il ne constitue pas un diagnostic médical. Son interprétation dépend notamment de "
            "l'âge et du contexte individuel. Ce rapport est fourni à titre informatif uniquement."
        ),
        "pdf_footer_note": "Rapport informatif uniquement — ne constitue pas un diagnostic médical.",
        "pdf_page": "Page {page} sur {total}",
    },
    "en": {
        "app_title": "BMI Calculator 2.0",
        "header_title": "BMI Calculator 2.0",
        "header_subtitle": "Calculate Body Mass Index, manage local user profiles, and track evolution over time",
        "language_label": "Language:",
        "appearance_label": "Appearance:",
        "theme_light": "Light",
        "theme_dark": "Dark",
        "info_privacy_btn": "Info & Privacy",
        "profile_section": "User Profile",
        "select_profile": "Select existing profile:",
        "active_profile_none": "Active profile: None (create a profile to save history)",
        "active_profile": "Active profile: {name}",
        "create_profile": "Create new profile:",
        "add_profile_btn": "Add Profile",
        "measurement_section": "BMI Measurement",
        "weight_label": "Weight:",
        "height_label": "Height:",
        "calculate_btn": "Calculate BMI",
        "clear_btn": "Clear",
        "result_section": "Result",
        "result_none": "No calculation yet",
        "result_prompt": "Enter weight and height, then click Calculate BMI.",
        "result_calc_only": "Calculated only. Create or select a profile to save this measurement.",
        "result_saved": "Saved to {name}'s history.",
        "result_save_failed": "Could not save measurement to database.",
        "cat_Underweight": "Underweight",
        "cat_Normal": "Normal",
        "cat_Overweight": "Overweight",
        "cat_Obese": "Obese",
        "desc_Underweight": "BMI is below 18.5 (Underweight range).",
        "desc_Normal": "BMI is between 18.5 and 24.9 (Normal range).",
        "desc_Overweight": "BMI is between 25.0 and 29.9 (Overweight range).",
        "desc_Obese": "BMI is 30.0 or higher (Obese range).",
        "data_mgmt_section": "Data Management",
        "backup_btn": "Backup Data",
        "restore_btn": "Restore Data",
        "analytics_section": "Analytics Summary",
        "kpi_current_bmi": "Current BMI",
        "kpi_average_bmi": "Average BMI",
        "kpi_min_max_bmi": "Min / Max BMI",
        "kpi_measurements": "Measurements",
        "kpi_trend_7d": "7-Day Trend",
        "kpi_trend_30d": "30-Day Trend",
        "insufficient_data": "Insufficient data",
        "history_section": "Measurement History",
        "export_csv_btn": "Export CSV",
        "export_pdf_btn": "Export PDF",
        "col_date": "Date & Time",
        "col_weight": "Weight ({unit})",
        "col_height": "Height ({unit})",
        "col_bmi": "BMI",
        "col_category": "Category",
        "chart_section": "BMI Evolution Chart",
        "refresh_chart_btn": "Refresh Chart",
        "chart_title_empty": "BMI Evolution",
        "chart_title_user": "BMI Evolution — {name}",
        "chart_msg_no_profile": "No user profile selected.\nCreate or select a profile to track BMI history.",
        "chart_msg_no_history": "No BMI history yet for {name}.\nCalculate and save a measurement to plot your trend.",
        "chart_ylabel": "BMI (kg/m²)",
        "chart_leg_under": "Underweight (<18.5)",
        "chart_leg_over": "Overweight (25.0)",
        "chart_leg_obese": "Obese (30.0)",
        "chart_leg_recorded": "Recorded BMI",
        "footer_disclaimer": (
            "Note: Standard adult BMI thresholds are general screening indicators (not a medical diagnosis; "
            "not for children, pregnancy, or muscular athletes). Local profiles are unauthenticated and unencrypted."
        ),
        "info_modal_title": "BMI Information & Privacy",
        "info_modal_body": (
            "Medical Information:\n"
            "• Standard adult BMI thresholds (<18.5, 18.5–24.9, 25.0–29.9, ≥30.0) are "
            "general screening references only.\n"
            "• They are not intended to interpret children's or adolescents' BMI.\n"
            "• They may not accurately reflect body composition for muscular athletes.\n"
            "• Pregnancy requires different clinical interpretation.\n"
            "• BMI alone cannot diagnose any health condition.\n\n"
            "Privacy & Local Storage:\n"
            "• Profiles are local display labels, not authenticated accounts.\n"
            "• Measurements are stored locally in an unencrypted SQLite database.\n"
            "• Anyone with access to this computer or database file may read the data."
        ),
        "dlg_db_error": "Database Error",
        "dlg_profile_error": "Profile Error",
        "dlg_invalid_input": "Invalid Input",
        "dlg_no_profile_title": "No Profile Selected",
        "dlg_no_profile_msg": "Please select or create a user profile before exporting.",
        "dlg_no_measures_title": "No Measurements",
        "dlg_no_measures_msg": "No BMI measurements are recorded for '{name}' to export.",
        "dlg_export_csv_title": "Export BMI History (CSV)",
        "dlg_export_pdf_title": "Export BMI Health Report (PDF)",
        "dlg_export_unavail": "Export Unavailable",
        "dlg_export_error": "Export Error",
        "dlg_export_ok_title": "Export Successful",
        "dlg_export_ok_msg": "Successfully exported {fmt} report for {name} to:\n{path}",
        "dlg_nothing_backup_title": "Nothing to Back Up",
        "dlg_nothing_backup_msg": "No profiles or BMI measurements exist yet to back up.",
        "dlg_backup_save_title": "Backup BMI Calculator Data",
        "dlg_backup_error": "Backup Error",
        "dlg_backup_ok_title": "Backup Successful",
        "dlg_backup_ok_msg": (
            "Portable backup created successfully.\n\n"
            "File: {path}\n"
            "Profiles: {profiles}\n"
            "Measurements: {records}\n"
            "SHA-256: {sha}..."
        ),
        "dlg_restore_select_title": "Select BMI Calculator Backup to Restore",
        "dlg_restore_invalid": "Invalid Backup",
        "dlg_restore_confirm_title": "Confirm Database Restore",
        "dlg_restore_confirm_msg": (
            "Backup file: {filename}\n"
            "Profiles detected: {profiles}\n"
            "Total measurements: {records}\n"
            "Backup timestamp: {ts}\n\n"
            "WARNING: Restoring this backup will replace your current local data "
            "(an automatic safety backup will be created first).\n\n"
            "Do you want to proceed?"
        ),
        "dlg_restore_failed": "Restore Failed",
        "dlg_restore_ok_title": "Restore Successful",
        "dlg_restore_ok_msg": (
            "Database restored successfully.\n\n"
            "Profiles restored: {profiles}\n"
            "Measurements restored: {records}"
        ),
        "splash_subtitle": "Personal BMI Tracking",
        "splash_loading": "Loading application...",
        "csv_headers": "Record ID,Recorded At (UTC),Weight ({w_unit}),Height ({h_unit}),BMI,Category,Weight Unit,Height Unit",
        "pdf_title": "BMI Health Report",
        "pdf_profile": "Profile: {name}",
        "pdf_generated": "Generated: {ts} UTC",
        "pdf_period": "Period: {start} to {end}",
        "pdf_summary": "Statistical Summary",
        "pdf_min_bmi": "Minimum BMI",
        "pdf_max_bmi": "Maximum BMI",
        "pdf_history_title": "BMI Health Report — Measurement History ({name})",
        "pdf_disclaimer_title": "Medical Disclaimer / Informational Notice",
        "pdf_disclaimer_body": (
            "BMI is a general screening indicator based on weight and height. "
            "It does not constitute a medical diagnosis. Its interpretation depends on "
            "age and individual context. This report is provided for informational purposes only."
        ),
        "pdf_footer_note": "Informational screening report only — not a medical diagnosis.",
        "pdf_page": "Page {page} of {total}",
    },
}


class TranslationManager:
    """Manages active UI language ('fr' / 'en') and atomic preference persistence."""

    def __init__(self, settings_path: str | Path | None = None) -> None:
        self.settings_path = (
            Path(settings_path) if settings_path is not None else get_default_settings_path()
        )
        self._language: str = DEFAULT_LANGUAGE
        self.load_preference()

    def get_language(self) -> str:
        """Return the active language code ('fr' or 'en')."""
        return self._language

    def set_language(self, lang: str, *, persist: bool = True) -> bool:
        """Set active language ('fr' or 'en'); falls back to 'fr' if unknown."""
        normalized = lang.strip().lower() if isinstance(lang, str) else DEFAULT_LANGUAGE
        self._language = normalized if normalized in SUPPORTED_LANGUAGES else DEFAULT_LANGUAGE
        if persist:
            return self.save_preference()
        return True

    def load_preference(self) -> str:
        """Load language preference from settings.json, falling back safely to 'fr'."""
        data = load_settings_dict(self.settings_path)
        val = data.get("language", DEFAULT_LANGUAGE)
        if isinstance(val, str) and val.strip().lower() in SUPPORTED_LANGUAGES:
            self._language = val.strip().lower()
        else:
            self._language = DEFAULT_LANGUAGE
        return self._language

    def save_preference(self) -> bool:
        """Persist active language without overwriting other keys in settings.json."""
        return update_setting(self.settings_path, "language", self._language)

    def t(self, key: str, **kwargs: object) -> str:
        """Translate a key for the active language, formatting placeholders if given."""
        table = TRANSLATIONS.get(self._language, TRANSLATIONS[DEFAULT_LANGUAGE])
        template = table.get(key) or TRANSLATIONS["en"].get(key) or key
        return template.format(**kwargs) if kwargs else template

    def translate_category(self, canonical_category: str) -> str:
        """Return localized display label for a canonical BMI category."""
        return self.t(f"cat_{canonical_category}")

    def translate_category_description(self, canonical_category: str) -> str:
        """Return localized explanatory text for a canonical BMI category."""
        return self.t(f"desc_{canonical_category}")
