"""Tkinter desktop GUI for the BMI Calculator Advanced Edition."""

from __future__ import annotations

from datetime import datetime, timezone
import re
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

from matplotlib.backends.backend_tkagg import FigureCanvasTkAgg
from matplotlib.figure import Figure

from app.analytics_service import ProfileAnalytics, compute_profile_analytics
from app.app_paths import get_resource_path
from app.backup_service import (
    BackupError,
    EmptyDatabaseBackupError,
    create_backup,
    default_backup_filename,
    inspect_backup,
    restore_backup,
)
from app.bmi_calculator import BMIResult, BMIValidationError, calculate_bmi
from app.chart_service import apply_theme_to_figure, build_bmi_trend_figure
from app.database import DatabaseError, DatabaseManager
from app.export_service import (
    EmptyHistoryExportError,
    ExportError,
    export_profile_csv,
    export_profile_pdf,
)
from app.history_service import BMIRecord, HistoryService
from app.i18n import TranslationManager
from app.theme_manager import ThemeManager
from app.units import (
    HEIGHT_UNITS,
    WEIGHT_UNITS,
    convert_height_from_m,
    convert_weight_from_kg,
    format_height,
    format_weight,
    parse_and_convert_height,
    parse_and_convert_weight,
)
from app.user_service import UserProfile, UserService, UserValidationError

MEDICAL_AND_PRIVACY_DISCLOSURE = (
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
)


def _format_display_timestamp(iso_timestamp: str) -> str:
    """Format an ISO-8601 timestamp for table display."""
    try:
        dt = datetime.fromisoformat(iso_timestamp)
        return dt.strftime("%Y-%m-%d %H:%M:%S")
    except ValueError:
        return iso_timestamp


class BMICalculatorApp(tk.Tk):
    """Main Tkinter application window for multi-user BMI tracking."""

    def __init__(
        self,
        db_manager: DatabaseManager,
        theme_manager: ThemeManager | None = None,
        translation_manager: TranslationManager | None = None,
    ) -> None:
        super().__init__()
        self.db_manager = db_manager
        self.theme_manager = theme_manager or ThemeManager()
        self.i18n = translation_manager or TranslationManager()
        self.user_service = UserService(db_manager)
        self.history_service = HistoryService(db_manager)

        self.users: list[UserProfile] = []
        self.active_user: UserProfile | None = None
        self.last_result: BMIResult | None = None
        self._last_save_state: str = ""  # "", "calc_only", "saved", "save_failed"
        self.chart_canvas: FigureCanvasTkAgg | None = None
        self.current_figure: Figure | None = None
        self._is_closing = False
        self._last_weight_unit = "kg"
        self._last_height_unit = "m"
        self._icon_photo: tk.PhotoImage | None = None

        self._surface_cards: list[tk.Frame] = []
        self._kpi_tiles: list[tk.Frame] = []
        self._kpi_title_labels: list[tuple[str, tk.Label]] = []
        self._last_trend_sufficient: dict[str, bool] = {"trend_7d": False, "trend_30d": False}
        self._last_analytics: ProfileAnalytics | None = None

        self.ttk_style = ttk.Style(self)
        self.title(self.i18n.t("app_title"))
        self.geometry("1280x980")
        self.minsize(1080, 880)
        self.protocol("WM_DELETE_WINDOW", self._on_close)
        self._apply_window_icon()

        self._configure_styles()
        self._build_layout()
        self._apply_language()
        self._apply_active_theme()
        self._initialize_data()

    def _apply_window_icon(self) -> None:
        """Load window icon (.ico / .png) safely in both source and PyInstaller modes."""
        ico_path = get_resource_path("assets/logo.ico")
        if ico_path.exists():
            try:
                self.iconbitmap(default=str(ico_path))
            except tk.TclError:
                pass
        png_path = get_resource_path("assets/logo.png")
        if png_path.exists():
            try:
                self._icon_photo = tk.PhotoImage(file=str(png_path))
                self.iconphoto(True, self._icon_photo)
            except tk.TclError:
                pass

    def _configure_styles(self) -> None:
        self.theme_manager.apply_ttk_styles(self.ttk_style)

    def _build_layout(self) -> None:
        self.columnconfigure(0, weight=1)
        self.rowconfigure(1, weight=1)

        # A. Header
        header_frame = ttk.Frame(self, style="App.TFrame", padding=(20, 10, 20, 4))
        header_frame.grid(row=0, column=0, sticky="ew")
        header_frame.columnconfigure(0, weight=1)

        title_block = ttk.Frame(header_frame, style="App.TFrame")
        title_block.grid(row=0, column=0, sticky="w")
        self.header_title_label = ttk.Label(
            title_block, text=self.i18n.t("header_title"), style="HeaderTitle.TLabel"
        )
        self.header_title_label.pack(anchor="w")
        self.header_sub_label = ttk.Label(
            title_block,
            text=self.i18n.t("header_subtitle"),
            style="HeaderSub.TLabel",
        )
        self.header_sub_label.pack(anchor="w", pady=(2, 0))

        header_controls = ttk.Frame(header_frame, style="App.TFrame")
        header_controls.grid(row=0, column=1, sticky="e", padx=(12, 0))

        self.lang_label = ttk.Label(
            header_controls, text=self.i18n.t("language_label"), style="HeaderSub.TLabel"
        )
        self.lang_label.pack(side="left", padx=(0, 6))
        self.lang_var = tk.StringVar(value=self.i18n.get_language())
        self.fr_radio = ttk.Radiobutton(
            header_controls,
            text="Français",
            value="fr",
            variable=self.lang_var,
            style="Theme.TRadiobutton",
            command=self._on_language_selected,
        )
        self.fr_radio.pack(side="left", padx=(0, 6))
        self.en_radio = ttk.Radiobutton(
            header_controls,
            text="English",
            value="en",
            variable=self.lang_var,
            style="Theme.TRadiobutton",
            command=self._on_language_selected,
        )
        self.en_radio.pack(side="left", padx=(0, 14))

        self.appearance_label = ttk.Label(
            header_controls, text=self.i18n.t("appearance_label"), style="HeaderSub.TLabel"
        )
        self.appearance_label.pack(side="left", padx=(0, 6))
        self.theme_var = tk.StringVar(value=self.theme_manager.get_current_theme())
        self.light_radio = ttk.Radiobutton(
            header_controls,
            text=self.i18n.t("theme_light"),
            value="light",
            variable=self.theme_var,
            style="Theme.TRadiobutton",
            command=self._on_theme_selected,
        )
        self.light_radio.pack(side="left", padx=(0, 6))
        self.dark_radio = ttk.Radiobutton(
            header_controls,
            text=self.i18n.t("theme_dark"),
            value="dark",
            variable=self.theme_var,
            style="Theme.TRadiobutton",
            command=self._on_theme_selected,
        )
        self.dark_radio.pack(side="left", padx=(0, 12))

        self.info_btn = ttk.Button(
            header_controls,
            text=self.i18n.t("info_privacy_btn"),
            style="Secondary.TButton",
            command=self._on_show_disclosures,
        )
        self.info_btn.pack(side="left")

        # Main two-column container
        main_frame = ttk.Frame(self, style="App.TFrame", padding=(20, 6, 20, 6))
        main_frame.grid(row=1, column=0, sticky="nsew")
        main_frame.columnconfigure(0, weight=4, minsize=410)
        main_frame.columnconfigure(1, weight=6, minsize=540)
        main_frame.rowconfigure(0, weight=1)

        # Left column: Profile + Calculator + Result + Data Management
        left_col = ttk.Frame(main_frame, style="App.TFrame")
        left_col.grid(row=0, column=0, sticky="nsew", padx=(0, 10))
        left_col.columnconfigure(0, weight=1)
        left_col.rowconfigure(2, weight=1)
        left_col.rowconfigure(3, weight=0)

        self._build_profile_card(left_col)
        self._build_calculator_card(left_col)
        self._build_result_card(left_col)
        self._build_data_management_card(left_col)

        # Right column: Analytics Dashboard + History Table + Chart
        right_col = ttk.Frame(main_frame, style="App.TFrame")
        right_col.grid(row=0, column=1, sticky="nsew", padx=(10, 0))
        right_col.columnconfigure(0, weight=1)
        right_col.rowconfigure(0, weight=0)
        right_col.rowconfigure(1, weight=3)
        right_col.rowconfigure(2, weight=6)

        self._build_analytics_card(right_col)
        self._build_history_card(right_col)
        self._build_chart_card(right_col)

        # Footer disclaimer
        footer = ttk.Frame(self, style="App.TFrame", padding=(20, 4, 20, 8))
        footer.grid(row=2, column=0, sticky="ew")
        footer.columnconfigure(0, weight=1)
        self.footer_label = ttk.Label(
            footer,
            text=(
                "Note: Standard adult BMI thresholds are general screening indicators (not a medical diagnosis; "
                "not for children, pregnancy, or muscular athletes). Local profiles are unauthenticated and unencrypted."
            ),
            style="Footer.TLabel",
            wraplength=980,
            justify="left",
        )
        self.footer_label.grid(row=0, column=0, sticky="ew")
        footer.bind(
            "<Configure>",
            lambda e: self.footer_label.configure(wraplength=max(320, e.width - 40)),
        )

    def _build_profile_card(self, parent: ttk.Frame) -> None:
        card = tk.Frame(
            parent, bg="#FFFFFF", highlightbackground="#CBD5E1", highlightthickness=1, padx=16, pady=8
        )
        card.grid(row=0, column=0, sticky="ew", pady=(0, 8))
        card.columnconfigure(0, weight=1)
        self._surface_cards.append(card)

        self.profile_title_lbl = ttk.Label(
            card, text=self.i18n.t("profile_section"), style="SectionTitle.TLabel"
        )
        self.profile_title_lbl.grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 6))

        self.select_profile_lbl = ttk.Label(
            card, text=self.i18n.t("select_profile"), style="Field.TLabel"
        )
        self.select_profile_lbl.grid(row=1, column=0, columnspan=2, sticky="w")
        self.profile_var = tk.StringVar()
        self.profile_combo = ttk.Combobox(
            card, textvariable=self.profile_var, state="readonly", font=("Segoe UI", 10)
        )
        self.profile_combo.grid(row=2, column=0, columnspan=2, sticky="ew", pady=(4, 6))
        self.profile_combo.bind("<<ComboboxSelected>>", self._on_profile_selected)

        self.active_profile_label = ttk.Label(
            card,
            text=self.i18n.t("active_profile_none"),
            style="Status.TLabel",
            wraplength=330,
            justify="left",
        )
        self.active_profile_label.grid(row=3, column=0, columnspan=2, sticky="ew", pady=(0, 6))
        card.bind(
            "<Configure>",
            lambda e: self.active_profile_label.configure(wraplength=max(200, e.width - 36)),
        )

        self.create_profile_lbl = ttk.Label(
            card, text=self.i18n.t("create_profile"), style="Field.TLabel"
        )
        self.create_profile_lbl.grid(row=4, column=0, columnspan=2, sticky="w")
        self.new_user_var = tk.StringVar()
        self.new_user_entry = ttk.Entry(
            card, textvariable=self.new_user_var, font=("Segoe UI", 10)
        )
        self.new_user_entry.grid(row=5, column=0, sticky="ew", pady=(4, 0), padx=(0, 8))
        self.new_user_entry.bind("<Return>", lambda _e: self._on_add_profile())

        self.add_profile_btn = ttk.Button(
            card, text=self.i18n.t("add_profile_btn"), style="Secondary.TButton", command=self._on_add_profile
        )
        self.add_profile_btn.grid(row=5, column=1, sticky="e", pady=(4, 0))

    def _build_calculator_card(self, parent: ttk.Frame) -> None:
        card = tk.Frame(
            parent, bg="#FFFFFF", highlightbackground="#CBD5E1", highlightthickness=1, padx=16, pady=8
        )
        card.grid(row=1, column=0, sticky="ew", pady=(0, 8))
        card.columnconfigure(0, weight=1)
        card.columnconfigure(1, weight=1)
        self._surface_cards.append(card)

        self.measurement_title_lbl = ttk.Label(
            card, text=self.i18n.t("measurement_section"), style="SectionTitle.TLabel"
        )
        self.measurement_title_lbl.grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 6))

        # Weight label + unit selector
        w_header = ttk.Frame(card, style="Card.TFrame")
        w_header.grid(row=1, column=0, sticky="ew")
        w_header.columnconfigure(0, weight=1)
        self.weight_lbl = ttk.Label(w_header, text=self.i18n.t("weight_label"), style="Field.TLabel")
        self.weight_lbl.grid(row=0, column=0, sticky="w")
        self.weight_unit_var = tk.StringVar(value="kg")
        self.weight_unit_combo = ttk.Combobox(
            w_header,
            textvariable=self.weight_unit_var,
            values=WEIGHT_UNITS,
            state="readonly",
            width=4,
            font=("Segoe UI", 9),
        )
        self.weight_unit_combo.grid(row=0, column=1, sticky="e")
        self.weight_unit_combo.bind("<<ComboboxSelected>>", self._on_weight_unit_changed)

        # Height label + unit selector
        h_header = ttk.Frame(card, style="Card.TFrame")
        h_header.grid(row=1, column=1, sticky="ew", padx=(8, 0))
        h_header.columnconfigure(0, weight=1)
        self.height_lbl = ttk.Label(h_header, text=self.i18n.t("height_label"), style="Field.TLabel")
        self.height_lbl.grid(row=0, column=0, sticky="w")
        self.height_unit_var = tk.StringVar(value="m")
        self.height_unit_combo = ttk.Combobox(
            h_header,
            textvariable=self.height_unit_var,
            values=HEIGHT_UNITS,
            state="readonly",
            width=4,
            font=("Segoe UI", 9),
        )
        self.height_unit_combo.grid(row=0, column=1, sticky="e")
        self.height_unit_combo.bind("<<ComboboxSelected>>", self._on_height_unit_changed)

        self.weight_var = tk.StringVar()
        self.weight_entry = ttk.Entry(card, textvariable=self.weight_var, font=("Segoe UI", 10))
        self.weight_entry.grid(row=2, column=0, sticky="ew", pady=(4, 10))
        self.weight_entry.bind("<Return>", lambda _e: self._on_calculate())

        self.height_var = tk.StringVar()
        self.height_entry = ttk.Entry(card, textvariable=self.height_var, font=("Segoe UI", 10))
        self.height_entry.grid(row=2, column=1, sticky="ew", pady=(4, 10), padx=(8, 0))
        self.height_entry.bind("<Return>", lambda _e: self._on_calculate())

        btn_row = ttk.Frame(card, style="Card.TFrame")
        btn_row.grid(row=3, column=0, columnspan=2, sticky="ew")
        btn_row.columnconfigure(0, weight=1)

        self.calculate_btn = ttk.Button(
            btn_row, text=self.i18n.t("calculate_btn"), style="Primary.TButton", command=self._on_calculate
        )
        self.calculate_btn.grid(row=0, column=0, sticky="ew", padx=(0, 8))

        self.clear_btn = ttk.Button(
            btn_row, text=self.i18n.t("clear_btn"), style="Secondary.TButton", command=self._on_clear
        )
        self.clear_btn.grid(row=0, column=1, sticky="e")

    def _build_result_card(self, parent: ttk.Frame) -> None:
        self.result_card = tk.Frame(
            parent, bg="#FFFFFF", highlightbackground="#CBD5E1", highlightthickness=2, padx=16, pady=8
        )
        self.result_card.grid(row=2, column=0, sticky="nsew")
        self.result_card.columnconfigure(0, weight=1)

        self.result_heading = tk.Label(
            self.result_card,
            text="Result",
            bg="#FFFFFF",
            fg="#0F172A",
            font=("Segoe UI", 11, "bold"),
            anchor="w",
        )
        self.result_heading.grid(row=0, column=0, sticky="w")

        self.bmi_value_label = tk.Label(
            self.result_card,
            text="--",
            bg="#FFFFFF",
            fg="#0F172A",
            font=("Segoe UI", 20, "bold"),
            anchor="w",
        )
        self.bmi_value_label.grid(row=1, column=0, sticky="w", pady=(2, 0))

        self.category_label = tk.Label(
            self.result_card,
            text="No calculation yet",
            bg="#FFFFFF",
            fg="#475569",
            font=("Segoe UI", 12, "bold"),
            anchor="w",
        )
        self.category_label.grid(row=2, column=0, sticky="w", pady=(0, 4))

        self.result_desc_label = tk.Label(
            self.result_card,
            text="Enter weight (kg) and height (m), then click Calculate BMI.",
            bg="#FFFFFF",
            fg="#475569",
            font=("Segoe UI", 9),
            justify="left",
            wraplength=330,
            anchor="w",
        )
        self.result_desc_label.grid(row=3, column=0, sticky="ew")

        self.save_status_label = tk.Label(
            self.result_card,
            text="",
            bg="#FFFFFF",
            fg="#64748B",
            font=("Segoe UI", 9, "italic"),
            justify="left",
            wraplength=330,
            anchor="w",
        )
        self.save_status_label.grid(row=4, column=0, sticky="ew", pady=(3, 0))
        self.result_card.bind("<Configure>", self._on_result_card_resize)

    def _build_data_management_card(self, parent: ttk.Frame) -> None:
        card = tk.Frame(
            parent, bg="#FFFFFF", highlightbackground="#CBD5E1", highlightthickness=1, padx=16, pady=6
        )
        card.grid(row=3, column=0, sticky="ew", pady=(6, 0))
        card.columnconfigure(0, weight=1)
        card.columnconfigure(1, weight=1)
        self._surface_cards.append(card)

        self.data_mgmt_title_lbl = ttk.Label(
            card, text=self.i18n.t("data_mgmt_section"), style="SectionTitle.TLabel"
        )
        self.data_mgmt_title_lbl.grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 6))
        self.backup_btn = ttk.Button(
            card,
            text=self.i18n.t("backup_btn"),
            style="Secondary.TButton",
            command=self._on_backup_data,
        )
        self.backup_btn.grid(row=1, column=0, sticky="ew", padx=(0, 6))

        self.restore_btn = ttk.Button(
            card,
            text=self.i18n.t("restore_btn"),
            style="Secondary.TButton",
            command=self._on_restore_data,
        )
        self.restore_btn.grid(row=1, column=1, sticky="ew", padx=(6, 0))

    def _build_analytics_card(self, parent: ttk.Frame) -> None:
        card = tk.Frame(
            parent, bg="#FFFFFF", highlightbackground="#CBD5E1", highlightthickness=1, padx=14, pady=8
        )
        card.grid(row=0, column=0, sticky="ew", pady=(0, 8))
        for col in range(3):
            card.columnconfigure(col, weight=1, uniform="kpi")
        self._surface_cards.append(card)

        self.analytics_title_lbl = ttk.Label(
            card, text=self.i18n.t("analytics_section"), style="SectionTitle.TLabel"
        )
        self.analytics_title_lbl.grid(row=0, column=0, columnspan=3, sticky="w", pady=(0, 6))

        self.kpi_labels: dict[str, tk.Label] = {}
        kpi_specs = [
            ("current_bmi", "kpi_current_bmi", 1, 0),
            ("average_bmi", "kpi_average_bmi", 1, 1),
            ("min_max_bmi", "kpi_min_max_bmi", 1, 2),
            ("count", "kpi_measurements", 2, 0),
            ("trend_7d", "kpi_trend_7d", 2, 1),
            ("trend_30d", "kpi_trend_30d", 2, 2),
        ]
        for key, title_key, r, c in kpi_specs:
            tile = tk.Frame(
                card, bg="#F8FAFC", highlightbackground="#E2E8F0", highlightthickness=1, padx=8, pady=5
            )
            tile.grid(row=r, column=c, sticky="nsew", padx=3, pady=3)
            self._kpi_tiles.append(tile)
            title_lbl = tk.Label(
                tile, text=self.i18n.t(title_key), bg="#F8FAFC", fg="#64748B", font=("Segoe UI", 8, "bold"), anchor="w"
            )
            title_lbl.pack(anchor="w")
            self._kpi_title_labels.append((title_key, title_lbl))
            val_lbl = tk.Label(
                tile, text="--", bg="#F8FAFC", fg="#0F172A", font=("Segoe UI", 10, "bold"), anchor="w"
            )
            val_lbl.pack(anchor="w", pady=(1, 0))
            self.kpi_labels[key] = val_lbl

    def _build_history_card(self, parent: ttk.Frame) -> None:
        card = tk.Frame(
            parent, bg="#FFFFFF", highlightbackground="#CBD5E1", highlightthickness=1, padx=16, pady=10
        )
        card.grid(row=1, column=0, sticky="nsew", pady=(0, 8))
        card.columnconfigure(0, weight=1)
        card.rowconfigure(1, weight=1)
        self._surface_cards.append(card)

        history_top = ttk.Frame(card, style="Card.TFrame")
        history_top.grid(row=0, column=0, columnspan=2, sticky="ew", pady=(0, 8))
        history_top.columnconfigure(0, weight=1)

        self.history_title_lbl = ttk.Label(
            history_top, text=self.i18n.t("history_section"), style="SectionTitle.TLabel"
        )
        self.history_title_lbl.grid(row=0, column=0, sticky="w")
        self.export_csv_btn = ttk.Button(
            history_top,
            text=self.i18n.t("export_csv_btn"),
            style="Secondary.TButton",
            command=self._on_export_csv,
        )
        self.export_csv_btn.grid(row=0, column=1, sticky="e", padx=(0, 6))

        self.export_pdf_btn = ttk.Button(
            history_top,
            text=self.i18n.t("export_pdf_btn"),
            style="Secondary.TButton",
            command=self._on_export_pdf,
        )
        self.export_pdf_btn.grid(row=0, column=2, sticky="e")

        columns = ("recorded_at", "weight_kg", "height_m", "bmi", "category")
        self.history_tree = ttk.Treeview(
            card, columns=columns, show="headings", selectmode="browse", height=5
        )
        self.history_tree.heading("recorded_at", text="Date & Time")
        self.history_tree.heading("weight_kg", text="Weight (kg)")
        self.history_tree.heading("height_m", text="Height (m)")
        self.history_tree.heading("bmi", text="BMI")
        self.history_tree.heading("category", text="Category")

        self.history_tree.column("recorded_at", width=180, anchor="w")
        self.history_tree.column("weight_kg", width=95, anchor="center")
        self.history_tree.column("height_m", width=90, anchor="center")
        self.history_tree.column("bmi", width=80, anchor="center")
        self.history_tree.column("category", width=110, anchor="center")

        scrollbar = ttk.Scrollbar(card, orient="vertical", command=self.history_tree.yview)
        self.history_tree.configure(yscrollcommand=scrollbar.set)

        self.history_tree.grid(row=1, column=0, sticky="nsew")
        scrollbar.grid(row=1, column=1, sticky="ns")

    def _build_chart_card(self, parent: ttk.Frame) -> None:
        card = tk.Frame(
            parent, bg="#FFFFFF", highlightbackground="#CBD5E1", highlightthickness=1, padx=16, pady=10
        )
        card.grid(row=2, column=0, sticky="nsew")
        card.columnconfigure(0, weight=1)
        card.rowconfigure(1, weight=1)
        self._surface_cards.append(card)

        top_bar = ttk.Frame(card, style="Card.TFrame")
        top_bar.grid(row=0, column=0, sticky="ew", pady=(0, 6))
        top_bar.columnconfigure(0, weight=1)

        self.chart_title_lbl = ttk.Label(
            top_bar, text=self.i18n.t("chart_section"), style="SectionTitle.TLabel"
        )
        self.chart_title_lbl.grid(row=0, column=0, sticky="w")
        self.show_chart_btn = ttk.Button(
            top_bar,
            text=self.i18n.t("refresh_chart_btn"),
            style="Secondary.TButton",
            command=self._refresh_chart,
        )
        self.show_chart_btn.grid(row=0, column=1, sticky="e")

        self.chart_container = ttk.Frame(card, style="Card.TFrame")
        self.chart_container.grid(row=1, column=0, sticky="nsew")
        self.chart_container.columnconfigure(0, weight=1)
        self.chart_container.rowconfigure(0, weight=1)

    def _initialize_data(self) -> None:
        try:
            self.db_manager.initialize()
            self._load_users()
        except DatabaseError as exc:
            messagebox.showerror("Database Error", str(exc), parent=self)
            self._render_empty_chart(None)

    def _on_result_card_resize(self, event: tk.Event) -> None:
        wrap = max(200, event.width - 36)
        self.result_desc_label.configure(wraplength=wrap)
        self.save_status_label.configure(wraplength=wrap)

    def _on_theme_selected(self) -> None:
        selected = self.theme_var.get()
        self.theme_manager.set_theme(selected, persist=True)
        self._apply_active_theme()

    def set_theme(self, theme_name: str) -> None:
        """Programmatically switch theme and update all UI & chart components."""
        self.theme_manager.set_theme(theme_name, persist=True)
        self.theme_var.set(self.theme_manager.get_current_theme())
        self._apply_active_theme()

    def _apply_active_theme(self) -> None:
        p = self.theme_manager.get_palette()
        self.configure(bg=p.bg_main)
        self.theme_manager.apply_ttk_styles(self.ttk_style)

        # Style Combobox popdown listboxes
        self.option_add("*TCombobox*Listbox.background", p.entry_bg)
        self.option_add("*TCombobox*Listbox.foreground", p.entry_fg)
        self.option_add("*TCombobox*Listbox.selectBackground", p.table_select_bg)
        self.option_add("*TCombobox*Listbox.selectForeground", p.table_select_fg)

        for card in self._surface_cards:
            card.configure(bg=p.bg_surface, highlightbackground=p.border)

        for tile in self._kpi_tiles:
            tile.configure(bg=p.bg_subsurface, highlightbackground=p.border)

        for title_key, title_lbl in self._kpi_title_labels:
            title_lbl.configure(bg=p.bg_subsurface, fg=p.fg_secondary)

        for key, val_lbl in self.kpi_labels.items():
            if key in self._last_trend_sufficient:
                fg = p.fg_primary if self._last_trend_sufficient[key] else p.fg_secondary
            else:
                fg = p.fg_primary
            val_lbl.configure(bg=p.bg_subsurface, fg=fg)

        if self.last_result is not None:
            self._display_result(self.last_result)
        else:
            self._reset_result_card()

        if self.current_figure is not None and self.chart_canvas is not None:
            apply_theme_to_figure(self.current_figure, p)
            self.chart_canvas.draw_idle()

    def _on_language_selected(self) -> None:
        self.set_language(self.lang_var.get())

    def set_language(self, language: str) -> None:
        """Programmatically switch UI language ('fr' / 'en') in place without losing state."""
        self.i18n.set_language(language, persist=True)
        self.lang_var.set(self.i18n.get_language())
        self._apply_language()

    def _apply_language(self) -> None:
        t = self.i18n.t
        self.title(t("app_title"))
        self.header_title_label.configure(text=t("header_title"))
        self.header_sub_label.configure(text=t("header_subtitle"))
        self.lang_label.configure(text=t("language_label"))
        self.appearance_label.configure(text=t("appearance_label"))
        self.light_radio.configure(text=t("theme_light"))
        self.dark_radio.configure(text=t("theme_dark"))
        self.info_btn.configure(text=t("info_privacy_btn"))

        self.profile_title_lbl.configure(text=t("profile_section"))
        self.select_profile_lbl.configure(text=t("select_profile"))
        self.create_profile_lbl.configure(text=t("create_profile"))
        self.add_profile_btn.configure(text=t("add_profile_btn"))
        if self.active_user is not None:
            self.active_profile_label.configure(text=t("active_profile", name=self.active_user.name))
        else:
            self.active_profile_label.configure(text=t("active_profile_none"))

        self.measurement_title_lbl.configure(text=t("measurement_section"))
        self.weight_lbl.configure(text=t("weight_label"))
        self.height_lbl.configure(text=t("height_label"))
        self.calculate_btn.configure(text=t("calculate_btn"))
        self.clear_btn.configure(text=t("clear_btn"))

        self.result_heading.configure(text=t("result_section"))
        if self.last_result is not None:
            self._display_result(self.last_result)
        else:
            self._reset_result_card()

        if self._last_save_state == "calc_only":
            self.save_status_label.configure(text=t("result_calc_only"))
        elif self._last_save_state == "saved" and self.active_user is not None:
            self.save_status_label.configure(text=t("result_saved", name=self.active_user.name))
        elif self._last_save_state == "save_failed":
            self.save_status_label.configure(text=t("result_save_failed"))

        self.data_mgmt_title_lbl.configure(text=t("data_mgmt_section"))
        self.backup_btn.configure(text=t("backup_btn"))
        self.restore_btn.configure(text=t("restore_btn"))

        self.analytics_title_lbl.configure(text=t("analytics_section"))
        for title_key, title_lbl in self._kpi_title_labels:
            title_lbl.configure(text=t(title_key))
        self._update_analytics_dashboard(self._last_analytics)

        self.history_title_lbl.configure(text=t("history_section"))
        self.export_csv_btn.configure(text=t("export_csv_btn"))
        self.export_pdf_btn.configure(text=t("export_pdf_btn"))
        self.history_tree.heading("recorded_at", text=t("col_date"))
        self.history_tree.heading("bmi", text=t("col_bmi"))
        self.history_tree.heading("category", text=t("col_category"))
        self._refresh_history_units()

        self.chart_title_lbl.configure(text=t("chart_section"))
        self.show_chart_btn.configure(text=t("refresh_chart_btn"))
        self._refresh_chart()

        self.footer_label.configure(text=t("footer_disclaimer"))

    def _on_show_disclosures(self) -> None:
        messagebox.showinfo(
            self.i18n.t("info_modal_title"),
            self.i18n.t("info_modal_body"),
            parent=self,
        )

    def _on_export_csv(self) -> None:
        self._run_export("csv")

    def _on_export_pdf(self) -> None:
        self._run_export("pdf")

    def _run_export(self, fmt: str) -> None:
        t = self.i18n.t
        if self.active_user is None:
            messagebox.showwarning(
                t("dlg_no_profile_title"),
                t("dlg_no_profile_msg"),
                parent=self,
            )
            return

        try:
            records = self.history_service.get_chart_series(self.active_user.id)
        except DatabaseError as exc:
            messagebox.showerror(t("dlg_db_error"), str(exc), parent=self)
            return

        if not records:
            messagebox.showwarning(
                t("dlg_no_measures_title"),
                t("dlg_no_measures_msg", name=self.active_user.name),
                parent=self,
            )
            return

        safe_name = re.sub(r"[^A-Za-z0-9_-]+", "_", self.active_user.name).strip("_") or "profile"
        date_tag = datetime.now(timezone.utc).strftime("%Y%m%d")
        if fmt == "csv":
            default_name = f"bmi_history_{safe_name}_{date_tag}.csv"
            filetypes = [("CSV files", "*.csv"), ("All files", "*.*")]
            ext = ".csv"
            title = t("dlg_export_csv_title")
        else:
            default_name = f"bmi_report_{safe_name}_{date_tag}.pdf"
            filetypes = [("PDF files", "*.pdf"), ("All files", "*.*")]
            ext = ".pdf"
            title = t("dlg_export_pdf_title")

        selected_path = filedialog.asksaveasfilename(
            parent=self,
            title=title,
            initialfile=default_name,
            defaultextension=ext,
            filetypes=filetypes,
            confirmoverwrite=True,
        )
        if not selected_path:
            return

        w_unit = self.weight_unit_var.get()
        h_unit = self.height_unit_var.get()
        try:
            if fmt == "csv":
                out = export_profile_csv(
                    self.active_user,
                    records,
                    selected_path,
                    weight_unit=w_unit,
                    height_unit=h_unit,
                    i18n=self.i18n,
                )
            else:
                out = export_profile_pdf(
                    self.active_user,
                    records,
                    selected_path,
                    weight_unit=w_unit,
                    height_unit=h_unit,
                    i18n=self.i18n,
                )
        except EmptyHistoryExportError as exc:
            messagebox.showwarning(t("dlg_export_unavail"), str(exc), parent=self)
            return
        except ExportError as exc:
            messagebox.showerror(t("dlg_export_error"), str(exc), parent=self)
            return

        messagebox.showinfo(
            t("dlg_export_ok_title"),
            t("dlg_export_ok_msg", fmt=fmt.upper(), name=self.active_user.name, path=out),
            parent=self,
        )

    def _on_backup_data(self) -> None:
        t = self.i18n.t
        try:
            users = self.user_service.list_users()
            if not users:
                messagebox.showwarning(
                    t("dlg_nothing_backup_title"),
                    t("dlg_nothing_backup_msg"),
                    parent=self,
                )
                return
        except DatabaseError as exc:
            messagebox.showerror(t("dlg_db_error"), str(exc), parent=self)
            return

        selected_path = filedialog.asksaveasfilename(
            parent=self,
            title=t("dlg_backup_save_title"),
            initialfile=default_backup_filename(),
            defaultextension=".sqlite",
            filetypes=[("SQLite Backup", "*.sqlite"), ("All files", "*.*")],
            confirmoverwrite=True,
        )
        if not selected_path:
            return

        try:
            result = create_backup(self.db_manager, selected_path, overwrite=True)
        except EmptyDatabaseBackupError as exc:
            messagebox.showwarning(t("dlg_nothing_backup_title"), str(exc), parent=self)
            return
        except (BackupError, DatabaseError) as exc:
            messagebox.showerror(t("dlg_backup_error"), str(exc), parent=self)
            return

        messagebox.showinfo(
            t("dlg_backup_ok_title"),
            t(
                "dlg_backup_ok_msg",
                path=result.backup_path,
                profiles=result.profile_count,
                records=result.record_count,
                sha=result.sha256[:16],
            ),
            parent=self,
        )

    def _on_restore_data(self) -> None:
        t = self.i18n.t
        selected_path = filedialog.askopenfilename(
            parent=self,
            title=t("dlg_restore_select_title"),
            filetypes=[("SQLite Backup", "*.sqlite *.db"), ("All files", "*.*")],
        )
        if not selected_path:
            return

        try:
            meta = inspect_backup(selected_path)
        except BackupError as exc:
            messagebox.showerror(t("dlg_restore_invalid"), str(exc), parent=self)
            return

        confirm = messagebox.askyesno(
            t("dlg_restore_confirm_title"),
            t(
                "dlg_restore_confirm_msg",
                filename=meta.file_path.name,
                profiles=meta.profile_count,
                records=meta.record_count,
                ts=meta.backup_timestamp,
            ),
            icon="warning",
            parent=self,
        )
        if not confirm:
            return

        try:
            res = restore_backup(self.db_manager, selected_path, confirmed=True)
            self.active_user = None
            self._on_clear()
            self._load_users()
        except (BackupError, DatabaseError) as exc:
            messagebox.showerror(t("dlg_restore_failed"), str(exc), parent=self)
            return

        messagebox.showinfo(
            t("dlg_restore_ok_title"),
            t("dlg_restore_ok_msg", profiles=res.profile_count, records=res.record_count),
            parent=self,
        )

    def _load_users(self, select_user_id: int | None = None) -> None:
        self.users = self.user_service.list_users()
        names = [u.name for u in self.users]
        self.profile_combo["values"] = names

        if not self.users:
            self.active_user = None
            self.profile_var.set("")
            self.active_profile_label.configure(
                text=self.i18n.t("active_profile_none")
            )
            self._on_clear()
            self._update_analytics_dashboard(None)
            self._populate_history([])
            self._render_empty_chart(None)
            return

        target: UserProfile | None = None
        if select_user_id is not None:
            target = next((u for u in self.users if u.id == select_user_id), None)
        if target is None and self.active_user is not None:
            target = next((u for u in self.users if u.id == self.active_user.id), None)
        if target is None:
            target = self.users[0]

        self._set_active_user(target)

    def _set_active_user(self, user: UserProfile) -> None:
        is_profile_change = self.active_user is None or self.active_user.id != user.id
        self.active_user = user
        self.profile_var.set(user.name)
        self.active_profile_label.configure(text=self.i18n.t("active_profile", name=user.name))
        if is_profile_change:
            self._on_clear()
        self._refresh_user_data()

    def _on_profile_selected(self, _event: object = None) -> None:
        selected_name = self.profile_var.get()
        selected = next((u for u in self.users if u.name == selected_name), None)
        if selected is not None:
            self._set_active_user(selected)

    def _on_add_profile(self) -> None:
        raw_name = self.new_user_var.get()
        try:
            created = self.user_service.create_user(raw_name)
        except (UserValidationError, DatabaseError) as exc:
            messagebox.showwarning(self.i18n.t("dlg_profile_error"), str(exc), parent=self)
            return

        self.new_user_var.set("")
        try:
            self._load_users(select_user_id=created.id)
        except DatabaseError as exc:
            messagebox.showerror(self.i18n.t("dlg_db_error"), str(exc), parent=self)

    def _on_weight_unit_changed(self, _event: object = None) -> None:
        new_unit = self.weight_unit_var.get()
        if new_unit == self._last_weight_unit:
            return
        raw = self.weight_var.get().strip()
        if raw:
            try:
                kg = parse_and_convert_weight(raw, self._last_weight_unit)
                self.weight_var.set(f"{convert_weight_from_kg(kg, new_unit):.2f}")
            except BMIValidationError:
                self.weight_var.set("")
        self._last_weight_unit = new_unit
        self._refresh_history_units()

    def _on_height_unit_changed(self, _event: object = None) -> None:
        new_unit = self.height_unit_var.get()
        if new_unit == self._last_height_unit:
            return
        raw = self.height_var.get().strip()
        if raw:
            try:
                meters = parse_and_convert_height(raw, self._last_height_unit)
                self.height_var.set(f"{convert_height_from_m(meters, new_unit):.2f}")
            except BMIValidationError:
                self.height_var.set("")
        self._last_height_unit = new_unit
        self._refresh_history_units()

    def _on_calculate(self) -> None:
        try:
            weight_kg = parse_and_convert_weight(self.weight_var.get(), self.weight_unit_var.get())
            height_m = parse_and_convert_height(self.height_var.get(), self.height_unit_var.get())
            result = calculate_bmi(weight_kg, height_m)
        except BMIValidationError as exc:
            messagebox.showwarning(self.i18n.t("dlg_invalid_input"), str(exc), parent=self)
            return

        self.last_result = result
        self._display_result(result)

        if self.active_user is None:
            self._last_save_state = "calc_only"
            self.save_status_label.configure(text=self.i18n.t("result_calc_only"))
            return

        try:
            self.history_service.record_measurement(self.active_user.id, result)
            self._last_save_state = "saved"
            self.save_status_label.configure(
                text=self.i18n.t("result_saved", name=self.active_user.name)
            )
            self._refresh_user_data()
        except DatabaseError as exc:
            self._last_save_state = "save_failed"
            self.save_status_label.configure(text=self.i18n.t("result_save_failed"))
            messagebox.showerror(self.i18n.t("dlg_db_error"), str(exc), parent=self)

    def _on_clear(self) -> None:
        self.weight_var.set("")
        self.height_var.set("")
        self.last_result = None
        self._last_save_state = ""
        self._reset_result_card()

    def _display_result(self, result: BMIResult) -> None:
        p = self.theme_manager.get_palette()
        bg_color, border_color, fg_color = self.theme_manager.get_category_colors(result.category)
        self.result_card.configure(
            bg=bg_color,
            highlightbackground=border_color,
        )
        for widget in (
            self.result_heading,
            self.bmi_value_label,
            self.category_label,
            self.result_desc_label,
            self.save_status_label,
        ):
            widget.configure(bg=bg_color)

        self.result_heading.configure(fg=p.fg_primary)
        self.bmi_value_label.configure(text=result.bmi_display, fg=fg_color)
        self.category_label.configure(text=self.i18n.translate_category(result.category), fg=fg_color)
        self.result_desc_label.configure(
            text=self.i18n.translate_category_description(result.category), fg=p.fg_primary
        )
        self.save_status_label.configure(fg=p.fg_secondary)

    def _reset_result_card(self) -> None:
        p = self.theme_manager.get_palette()
        self.result_card.configure(bg=p.bg_surface, highlightbackground=p.border)
        for widget in (
            self.result_heading,
            self.bmi_value_label,
            self.category_label,
            self.result_desc_label,
            self.save_status_label,
        ):
            widget.configure(bg=p.bg_surface)

        self.result_heading.configure(fg=p.fg_primary)
        self.bmi_value_label.configure(text="--", fg=p.fg_primary)
        self.category_label.configure(text=self.i18n.t("result_none"), fg=p.fg_secondary)
        self.result_desc_label.configure(
            text=self.i18n.t("result_prompt"),
            fg=p.fg_secondary,
        )
        self.save_status_label.configure(text="", fg=p.fg_secondary)

    def _update_analytics_dashboard(self, analytics: ProfileAnalytics | None) -> None:
        self._last_analytics = analytics
        p = self.theme_manager.get_palette()
        insufficient = self.i18n.t("insufficient_data")
        if analytics is None or analytics.measurement_count == 0:
            self._last_trend_sufficient = {"trend_7d": False, "trend_30d": False}
            self.kpi_labels["current_bmi"].configure(text="--", fg=p.fg_primary)
            self.kpi_labels["average_bmi"].configure(text="--", fg=p.fg_primary)
            self.kpi_labels["min_max_bmi"].configure(text="--", fg=p.fg_primary)
            self.kpi_labels["count"].configure(text="0", fg=p.fg_primary)
            self.kpi_labels["trend_7d"].configure(text=insufficient, fg=p.fg_secondary)
            self.kpi_labels["trend_30d"].configure(text=insufficient, fg=p.fg_secondary)
            return

        cat_display = self.i18n.translate_category(str(analytics.latest_category))
        self.kpi_labels["current_bmi"].configure(
            text=f"{analytics.latest_bmi:.2f} ({cat_display})", fg=p.fg_primary
        )
        self.kpi_labels["average_bmi"].configure(text=f"{analytics.average_bmi:.2f}", fg=p.fg_primary)
        self.kpi_labels["min_max_bmi"].configure(
            text=f"{analytics.min_bmi:.2f} / {analytics.max_bmi:.2f}", fg=p.fg_primary
        )
        self.kpi_labels["count"].configure(text=str(analytics.measurement_count), fg=p.fg_primary)

        for key, trend in (("trend_7d", analytics.trend_7d), ("trend_30d", analytics.trend_30d)):
            self._last_trend_sufficient[key] = trend.has_sufficient_data
            color = p.fg_primary if trend.has_sufficient_data else p.fg_secondary
            label_text = trend.status_text if trend.has_sufficient_data else insufficient
            self.kpi_labels[key].configure(text=label_text, fg=color)

    def _refresh_history_units(self) -> None:
        w_unit = self.weight_unit_var.get()
        h_unit = self.height_unit_var.get()
        self.history_tree.heading("weight_kg", text=self.i18n.t("col_weight", unit=w_unit))
        self.history_tree.heading("height_m", text=self.i18n.t("col_height", unit=h_unit))
        if self.active_user is not None:
            try:
                history = self.history_service.get_user_history(self.active_user.id, descending=True)
                self._populate_history(history)
            except DatabaseError:
                pass

    def _refresh_user_data(self) -> None:
        if self.active_user is None:
            self._update_analytics_dashboard(None)
            self._populate_history([])
            self._render_empty_chart(None)
            return

        try:
            chronological = self.history_service.get_chart_series(self.active_user.id)
            analytics = compute_profile_analytics(chronological)
            self._update_analytics_dashboard(analytics)
            self._populate_history(list(reversed(chronological)))
            fig = build_bmi_trend_figure(
                self.active_user.name,
                chronological,
                palette=self.theme_manager.get_palette(),
                i18n=self.i18n,
            )
            self._mount_figure(fig)
        except DatabaseError as exc:
            messagebox.showerror(self.i18n.t("dlg_db_error"), str(exc), parent=self)

    def _populate_history(self, records: list[BMIRecord]) -> None:
        for item in self.history_tree.get_children():
            self.history_tree.delete(item)

        w_unit = self.weight_unit_var.get()
        h_unit = self.height_unit_var.get()
        for rec in records:
            self.history_tree.insert(
                "",
                "end",
                values=(
                    _format_display_timestamp(rec.recorded_at),
                    format_weight(rec.weight_kg, w_unit),
                    format_height(rec.height_m, h_unit),
                    f"{rec.bmi:.2f}",
                    self.i18n.translate_category(rec.category),
                ),
            )

    def _refresh_chart(self) -> None:
        if self.active_user is None:
            self._render_empty_chart(None)
            return

        try:
            series = self.history_service.get_chart_series(self.active_user.id)
        except DatabaseError as exc:
            messagebox.showerror(self.i18n.t("dlg_db_error"), str(exc), parent=self)
            return

        fig = build_bmi_trend_figure(
            self.active_user.name,
            series,
            palette=self.theme_manager.get_palette(),
            i18n=self.i18n,
        )
        self._mount_figure(fig)

    def _render_empty_chart(self, user_name: str | None) -> None:
        fig = build_bmi_trend_figure(
            user_name,
            [],
            palette=self.theme_manager.get_palette(),
            i18n=self.i18n,
        )
        self._mount_figure(fig)

    def _dispose_chart(self) -> None:
        if self.chart_canvas is not None:
            try:
                self.chart_canvas.get_tk_widget().destroy()
            except tk.TclError:
                pass
            self.chart_canvas = None
        if self.current_figure is not None:
            self.current_figure.clear()
            self.current_figure = None

    def _mount_figure(self, fig: Figure) -> None:
        self._dispose_chart()
        self.current_figure = fig
        self.chart_canvas = FigureCanvasTkAgg(fig, master=self.chart_container)
        self.chart_canvas.draw()
        self.chart_canvas.get_tk_widget().grid(row=0, column=0, sticky="nsew")

    def _on_close(self) -> None:
        """Dispose Matplotlib/Tk resources and exit cleanly."""
        if self._is_closing:
            return
        self._is_closing = True
        self._dispose_chart()
        try:
            self.quit()
        except tk.TclError:
            pass
        try:
            self.destroy()
        except tk.TclError:
            pass
