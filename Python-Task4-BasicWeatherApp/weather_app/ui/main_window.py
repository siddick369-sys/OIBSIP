"""Main Tkinter/ttk window for Basic Weather App with non-blocking worker threads."""

from __future__ import annotations

import queue
import threading
import tkinter as tk
from datetime import datetime, timedelta, timezone
from tkinter import ttk
from typing import Optional

from weather_app.config import AppConfig, ConfigManager
from weather_app.models import (
    ApiResponseError,
    CityNotFoundError,
    Location,
    NetworkError,
    WeatherReport,
)
from weather_app.notifications.notifier import send_windows_toast
from weather_app.notifications.rules import build_daily_bulletin, evaluate_unusual_weather
from weather_app.notifications.scheduler import TaskSchedulerManager
from weather_app.units import (
    TEMP_CELSIUS,
    TEMP_FAHRENHEIT,
    WIND_KMH,
    WIND_MPH,
    convert_temperature,
    convert_wind_speed,
    format_temperature,
    format_wind_speed,
)
from weather_app.ui.theme import ThemePalette, apply_ttk_styles, get_palette
from weather_app.weather_codes import get_weather_code_info
from weather_app.weather_service import WeatherService

_STRINGS: dict[str, dict[str, str]] = {
    "en": {
        "app_title": "Basic Weather App",
        "no_city": "No city selected — search for a city below",
        "search_placeholder": "Enter city name (e.g. Paris, Tokyo, New York)...",
        "search_btn": "Search",
        "refresh_btn": "Refresh",
        "theme_light": "☀ Light",
        "theme_dark": "🌙 Dark",
        "empty_query": "Please enter a city name.",
        "short_query": "Please enter at least 2 characters.",
        "loading_search": "Searching for city...",
        "loading_weather": "Fetching weather data...",
        "disambiguate": "Multiple cities found. Please select one:",
        "select_btn": "Select",
        "feels_like": "Feels like",
        "humidity": "Humidity",
        "wind": "Wind",
        "local_time": "Local time",
        "forecast_title": "5-Day Forecast",
        "last_updated": "Last updated: {ts}",
        "never_updated": "Not yet updated",
        "attribution": "Weather data by Open-Meteo.com (CC-BY 4.0)",
        "welcome_hint": "Search for any city to view current conditions and a 5-day forecast.",
        "err_not_found": "City not found. Try adding a country name (e.g. 'Paris, France').",
        "err_network": "Connection problem: unable to reach Open-Meteo.",
        "err_timeout": "Request timed out. Please try again.",
        "err_api": "Weather service returned an unexpected response.",
        "notif_btn": "🔔 Alerts",
        "notif_title": "Notification Settings",
        "notif_enable": "Enable Windows weather notifications",
        "notif_unusual": "Unusual weather alerts (heat, cold, wind, storm, snow, fog)",
        "notif_daily": "Daily weather bulletin",
        "notif_hour": "Bulletin time (local):",
        "notif_autostart": "Run in background when closed (Windows Task Scheduler)",
        "notif_test_btn": "Test Notification",
        "notif_check_btn": "Check Now",
        "notif_save_btn": "Save & Close",
        "notif_test_sent": "Test notification sent.",
        "notif_no_city": "Select a city first to check weather alerts.",
    },
    "fr": {
        "app_title": "Basic Weather App",
        "no_city": "Aucune ville sélectionnée — recherchez une ville ci-dessous",
        "search_placeholder": "Entrez une ville (ex. Paris, Lyon, Montréal)...",
        "search_btn": "Rechercher",
        "refresh_btn": "Actualiser",
        "theme_light": "☀ Clair",
        "theme_dark": "🌙 Sombre",
        "empty_query": "Veuillez saisir le nom d'une ville.",
        "short_query": "Veuillez saisir au moins 2 caractères.",
        "loading_search": "Recherche de la ville...",
        "loading_weather": "Chargement des données météo...",
        "disambiguate": "Plusieurs villes trouvées. Sélectionnez la bonne :",
        "select_btn": "Choisir",
        "feels_like": "Ressenti",
        "humidity": "Humidité",
        "wind": "Vent",
        "local_time": "Heure locale",
        "forecast_title": "Prévisions sur 5 jours",
        "last_updated": "Dernière mise à jour : {ts}",
        "never_updated": "Pas encore actualisé",
        "attribution": "Données météo par Open-Meteo.com (CC-BY 4.0)",
        "welcome_hint": "Recherchez une ville pour afficher la météo actuelle et les prévisions sur 5 jours.",
        "err_not_found": "Ville introuvable. Essayez d'ajouter le pays (ex. 'Paris, France').",
        "err_network": "Problème de connexion : impossible de joindre Open-Meteo.",
        "err_timeout": "Délai d'attente dépassé. Veuillez réessayer.",
        "err_api": "Le service météo a renvoyé une réponse invalide.",
        "notif_btn": "🔔 Alertes",
        "notif_title": "Paramètres des notifications",
        "notif_enable": "Activer les notifications météo Windows",
        "notif_unusual": "Alertes conditions inhabituelles (chaleur, froid, vent, orage, neige, brouillard)",
        "notif_daily": "Bulletin météo quotidien",
        "notif_hour": "Heure du bulletin (locale) :",
        "notif_autostart": "Exécuter en arrière-plan si fermé (Planificateur Windows)",
        "notif_test_btn": "Tester la notification",
        "notif_check_btn": "Vérifier maintenant",
        "notif_save_btn": "Enregistrer",
        "notif_test_sent": "Notification de test envoyée.",
        "notif_no_city": "Sélectionnez d'abord une ville pour vérifier les alertes.",
    },
}


class MainWindow:
    """Main Tkinter/ttk controller and view for Basic Weather App."""

    POLL_INTERVAL_MS = 100

    def __init__(
        self,
        root: tk.Tk,
        service: Optional[WeatherService] = None,
        config_manager: Optional[ConfigManager] = None,
        auto_restore: bool = True,
    ) -> None:
        self.root = root
        self.service = service or WeatherService()
        self.config_manager = config_manager or ConfigManager()
        self.config: AppConfig = self.config_manager.load()

        self._result_queue: queue.Queue[tuple[int, str, object]] = queue.Queue()
        self._request_seq: int = 0
        self._in_flight_key: Optional[str] = None
        self._is_loading: bool = False
        self._is_closing: bool = False
        self._poll_job: Optional[str] = None

        self._current_location: Optional[Location] = self.config.last_city
        self._current_report: Optional[WeatherReport] = None
        self._disambiguation_candidates: list[Location] = []
        self._palette: ThemePalette = get_palette(self.config.theme)

        self.style = ttk.Style(self.root)
        self._configure_window()
        self._build_widgets()
        self._apply_theme()
        self._refresh_static_texts()

        self._poll_job = self.root.after(self.POLL_INTERVAL_MS, self._poll_queue)
        self.root.protocol("WM_DELETE_WINDOW", self._on_close)

        if auto_restore and self._current_location is not None:
            self.root.after(50, lambda: self.fetch_weather_for_location(self._current_location))

    def _tr(self, key: str) -> str:
        lang = self.config.language if self.config.language in _STRINGS else "en"
        return _STRINGS[lang].get(key, _STRINGS["en"].get(key, key))

    def _configure_window(self) -> None:
        self.root.title("Basic Weather App — OIBSIP")
        self.root.geometry("920x700")
        self.root.minsize(760, 620)
        self.root.columnconfigure(0, weight=1)
        self.root.rowconfigure(0, weight=1)

    def _build_widgets(self) -> None:
        self.main_frame = ttk.Frame(self.root, style="App.TFrame", padding=(18, 14))
        self.main_frame.grid(row=0, column=0, sticky="nsew")
        self.main_frame.columnconfigure(0, weight=1)
        self.main_frame.rowconfigure(4, weight=1)

        # 1. Header
        self.header_frame = ttk.Frame(self.main_frame, style="App.TFrame")
        self.header_frame.grid(row=0, column=0, sticky="ew", pady=(0, 10))
        self.header_frame.columnconfigure(0, weight=1)

        title_box = ttk.Frame(self.header_frame, style="App.TFrame")
        title_box.grid(row=0, column=0, sticky="nw", padx=(0, 12))
        self.title_label = ttk.Label(title_box, text="", style="Title.TLabel")
        self.title_label.grid(row=0, column=0, sticky="w")
        self.location_label = ttk.Label(title_box, text="", style="Muted.TLabel", wraplength=480)
        self.location_label.grid(row=1, column=0, sticky="w", pady=(2, 0))

        controls = ttk.Frame(self.header_frame, style="App.TFrame")
        controls.grid(row=0, column=1, sticky="ne")

        self.temp_unit_btn = ttk.Button(
            controls, text="°C", style="Secondary.TButton", width=5, command=self.toggle_temperature_unit
        )
        self.temp_unit_btn.grid(row=0, column=0, padx=(0, 6))

        self.wind_unit_btn = ttk.Button(
            controls, text="km/h", style="Secondary.TButton", width=6, command=self.toggle_wind_unit
        )
        self.wind_unit_btn.grid(row=0, column=1, padx=(0, 6))

        self.lang_btn = ttk.Button(
            controls, text="EN", style="Secondary.TButton", width=4, command=self.toggle_language
        )
        self.lang_btn.grid(row=0, column=2, padx=(0, 6))

        self.theme_btn = ttk.Button(
            controls, text="", style="Secondary.TButton", command=self.toggle_theme
        )
        self.theme_btn.grid(row=0, column=3, padx=(0, 6))

        self.notif_btn = ttk.Button(
            controls, text="", style="Secondary.TButton", command=self.open_notifications_dialog
        )
        self.notif_btn.grid(row=0, column=4)

        # 2. Search Bar
        self.search_frame = ttk.Frame(self.main_frame, style="App.TFrame")
        self.search_frame.grid(row=1, column=0, sticky="ew", pady=(0, 8))
        self.search_frame.columnconfigure(0, weight=1)

        self.search_var = tk.StringVar()
        self.search_entry = ttk.Entry(
            self.search_frame, textvariable=self.search_var, style="Search.TEntry", font=("Segoe UI", 10)
        )
        self.search_entry.grid(row=0, column=0, sticky="ew", padx=(0, 8))
        self.search_entry.bind("<Return>", lambda _e: self.on_search())

        self.search_btn = ttk.Button(
            self.search_frame, text="", style="Accent.TButton", command=self.on_search
        )
        self.search_btn.grid(row=0, column=1)

        # 3. Status Banner + Disambiguation Panel (hidden by default)
        self.banner_label = tk.Label(
            self.main_frame,
            text="",
            font=("Segoe UI", 9),
            anchor="w",
            padx=10,
            pady=6,
        )
        self.banner_label.grid(row=2, column=0, sticky="ew", pady=(0, 8))
        self.banner_label.grid_remove()

        self.disambig_frame = ttk.Frame(self.main_frame, style="Card.TFrame", padding=(10, 8))
        self.disambig_frame.grid(row=3, column=0, sticky="ew", pady=(0, 8))
        self.disambig_frame.columnconfigure(0, weight=1)
        self.disambig_title = ttk.Label(self.disambig_frame, text="", style="CardHeading.TLabel")
        self.disambig_title.grid(row=0, column=0, columnspan=2, sticky="w", pady=(0, 6))
        self.disambig_listbox = tk.Listbox(
            self.disambig_frame, height=4, font=("Segoe UI", 10), activestyle="none", borderwidth=1
        )
        self.disambig_listbox.grid(row=1, column=0, sticky="ew", padx=(0, 8))
        self.disambig_listbox.bind("<Double-Button-1>", lambda _e: self._on_select_disambiguated())
        self.disambig_select_btn = ttk.Button(
            self.disambig_frame, text="", style="Accent.TButton", command=self._on_select_disambiguated
        )
        self.disambig_select_btn.grid(row=1, column=1, sticky="ns")
        self.disambig_frame.grid_remove()

        # 4. Content Area (Current Weather + 5-Day Forecast)
        self.content_frame = ttk.Frame(self.main_frame, style="App.TFrame")
        self.content_frame.grid(row=4, column=0, sticky="nsew")
        self.content_frame.columnconfigure(0, weight=1)
        self.content_frame.rowconfigure(1, weight=1)

        # Current Weather Card
        self.current_card = ttk.Frame(self.content_card_parent(), style="Card.TFrame", padding=(18, 16))
        self.current_card.grid(row=0, column=0, sticky="ew", pady=(0, 12))
        self.current_card.columnconfigure(1, weight=1)

        self.current_icon_label = ttk.Label(self.current_card, text="☀", style="HeroIcon.TLabel")
        self.current_icon_label.grid(row=0, column=0, rowspan=2, padx=(0, 14), sticky="w")

        temp_box = ttk.Frame(self.current_card, style="Inner.TFrame")
        temp_box.grid(row=0, column=1, rowspan=2, sticky="w")
        self.current_temp_label = ttk.Label(temp_box, text="--", style="HeroTemp.TLabel")
        self.current_temp_label.grid(row=0, column=0, sticky="w")
        self.current_desc_label = ttk.Label(temp_box, text="", style="CardHeading.TLabel")
        self.current_desc_label.grid(row=1, column=0, sticky="w")

        metrics_box = ttk.Frame(self.current_card, style="Inner.TFrame")
        metrics_box.grid(row=0, column=2, rowspan=2, sticky="e")
        self.feels_label = ttk.Label(metrics_box, text="", style="Card.TLabel")
        self.feels_label.grid(row=0, column=0, sticky="e", pady=2)
        self.humidity_label = ttk.Label(metrics_box, text="", style="Card.TLabel")
        self.humidity_label.grid(row=1, column=0, sticky="e", pady=2)
        self.wind_label = ttk.Label(metrics_box, text="", style="Card.TLabel")
        self.wind_label.grid(row=2, column=0, sticky="e", pady=2)
        self.local_time_label = ttk.Label(metrics_box, text="", style="CardMuted.TLabel")
        self.local_time_label.grid(row=3, column=0, sticky="e", pady=(4, 0))

        # 5-Day Forecast Section
        self.forecast_section = ttk.Frame(self.content_frame, style="App.TFrame")
        self.forecast_section.grid(row=1, column=0, sticky="nsew")
        for idx in range(5):
            self.forecast_section.columnconfigure(idx, weight=1, uniform="day")
        self.forecast_section.rowconfigure(1, weight=1)

        self.forecast_heading = ttk.Label(self.forecast_section, text="", style="App.TLabel", font=("Segoe UI", 11, "bold"))
        self.forecast_heading.grid(row=0, column=0, columnspan=5, sticky="w", pady=(0, 8))

        self.day_cards: list[dict[str, ttk.Label]] = []
        for idx in range(5):
            card = ttk.Frame(self.forecast_section, style="Card.TFrame", padding=(10, 12))
            card.grid(row=1, column=idx, sticky="nsew", padx=(0 if idx == 0 else 6, 0))
            card.columnconfigure(0, weight=1)
            card.rowconfigure(2, weight=1)
            day_lbl = ttk.Label(card, text="--", style="CardHeading.TLabel", anchor="center")
            day_lbl.grid(row=0, column=0, sticky="ew")
            icon_lbl = ttk.Label(card, text="•", style="DayIcon.TLabel", anchor="center")
            icon_lbl.grid(row=1, column=0, pady=(8, 6))
            desc_lbl = ttk.Label(card, text="--", style="CardMuted.TLabel", anchor="center", wraplength=135, justify="center")
            desc_lbl.grid(row=2, column=0, sticky="new", pady=(0, 8))
            temp_lbl = ttk.Label(card, text="-- / --", style="Card.TLabel", anchor="center", font=("Segoe UI", 10, "bold"))
            temp_lbl.grid(row=3, column=0, sticky="sew")
            self.day_cards.append(
                {"day": day_lbl, "icon": icon_lbl, "desc": desc_lbl, "temp": temp_lbl}
            )

        # 5. Footer
        self.footer_frame = ttk.Frame(self.main_frame, style="App.TFrame")
        self.footer_frame.grid(row=5, column=0, sticky="ew", pady=(12, 0))
        self.footer_frame.columnconfigure(1, weight=1)

        self.refresh_btn = ttk.Button(
            self.footer_frame, text="", style="Secondary.TButton", command=self.on_refresh
        )
        self.refresh_btn.grid(row=0, column=0, sticky="w", padx=(0, 12))

        self.updated_label = ttk.Label(self.footer_frame, text="", style="Muted.TLabel")
        self.updated_label.grid(row=0, column=1, sticky="w")

        self.attribution_label = ttk.Label(self.footer_frame, text="", style="Muted.TLabel")
        self.attribution_label.grid(row=0, column=2, sticky="e")

    def content_card_parent(self) -> ttk.Frame:
        return self.content_frame

    def _apply_theme(self) -> None:
        self._palette = get_palette(self.config.theme)
        self.root.configure(bg=self._palette.bg)
        apply_ttk_styles(self.style, self._palette)
        self.disambig_listbox.configure(
            bg=self._palette.entry_bg,
            fg=self._palette.entry_fg,
            selectbackground=self._palette.accent,
            selectforeground=self._palette.accent_fg,
        )
        self.theme_btn.configure(
            text=self._tr("theme_dark") if self.config.theme == "light" else self._tr("theme_light")
        )

    def _refresh_static_texts(self) -> None:
        self.title_label.configure(text=self._tr("app_title"))
        self.search_btn.configure(text=self._tr("search_btn"))
        self.refresh_btn.configure(text=self._tr("refresh_btn"))
        self.notif_btn.configure(text=self._tr("notif_btn"))
        self.disambig_title.configure(text=self._tr("disambiguate"))
        self.disambig_select_btn.configure(text=self._tr("select_btn"))
        self.forecast_heading.configure(text=self._tr("forecast_title"))
        self.attribution_label.configure(text=self._tr("attribution"))
        self.temp_unit_btn.configure(text="°F" if self.config.temperature_unit == TEMP_FAHRENHEIT else "°C")
        self.wind_unit_btn.configure(text="mph" if self.config.wind_speed_unit == WIND_MPH else "km/h")
        self.lang_btn.configure(text=self.config.language.upper())
        self.theme_btn.configure(
            text=self._tr("theme_dark") if self.config.theme == "light" else self._tr("theme_light")
        )

        if self._current_report is not None:
            self._render_report(self._current_report)
        else:
            self.location_label.configure(text=self._tr("no_city"))
            self.current_desc_label.configure(text=self._tr("welcome_hint"))
            self.updated_label.configure(text=self._tr("never_updated"))

    def _show_banner(self, message: str, kind: str = "info") -> None:
        bg = self._palette.error_bg if kind == "error" else self._palette.info_bg
        fg = self._palette.error_fg if kind == "error" else self._palette.info_fg
        self.banner_label.configure(text=message, bg=bg, fg=fg)
        self.banner_label.grid()

    def _hide_banner(self) -> None:
        self.banner_label.grid_remove()

    def _set_loading(self, loading: bool, message: str = "") -> None:
        self._is_loading = loading
        state = "disabled" if loading else "normal"
        self.search_btn.configure(state=state)
        self.refresh_btn.configure(state=state if self._current_location else "disabled")
        self.search_entry.configure(state=state)
        if loading and message:
            self._show_banner(message, kind="info")

    def toggle_theme(self) -> None:
        self.config.theme = "dark" if self.config.theme == "light" else "light"
        self._apply_theme()
        self._save_config_safe()

    def toggle_language(self) -> None:
        self.config.language = "fr" if self.config.language == "en" else "en"
        self._refresh_static_texts()
        self._save_config_safe()

    def toggle_temperature_unit(self) -> None:
        self.config.temperature_unit = (
            TEMP_FAHRENHEIT if self.config.temperature_unit == TEMP_CELSIUS else TEMP_CELSIUS
        )
        self._refresh_static_texts()
        self._save_config_safe()

    def toggle_wind_unit(self) -> None:
        self.config.wind_speed_unit = (
            WIND_MPH if self.config.wind_speed_unit == WIND_KMH else WIND_KMH
        )
        self._refresh_static_texts()
        self._save_config_safe()

    def _save_config_safe(self) -> None:
        try:
            self.config_manager.save(self.config)
        except OSError:
            pass

    def on_search(self) -> None:
        query = self.search_var.get().strip()
        if not query:
            self._show_banner(self._tr("empty_query"), kind="error")
            return
        if len(query) < 2:
            self._show_banner(self._tr("short_query"), kind="error")
            return

        req_key = f"search:{query.lower()}:{self.config.language}"
        if self._is_loading and self._in_flight_key == req_key:
            return

        self.disambig_frame.grid_remove()
        self._request_seq += 1
        req_id = self._request_seq
        self._in_flight_key = req_key
        self._set_loading(True, self._tr("loading_search"))

        lang = self.config.language
        thread = threading.Thread(
            target=self._worker_search,
            args=(req_id, query, lang),
            daemon=True,
        )
        thread.start()

    def on_refresh(self) -> None:
        if self._current_location is None:
            return
        self.fetch_weather_for_location(self._current_location)

    def fetch_weather_for_location(self, location: Location) -> None:
        req_key = f"weather:{location.latitude:.4f},{location.longitude:.4f}"
        if self._is_loading and self._in_flight_key == req_key:
            return

        self._request_seq += 1
        req_id = self._request_seq
        self._in_flight_key = req_key
        self._set_loading(True, self._tr("loading_weather"))

        temp_unit = self.config.temperature_unit
        wind_unit = self.config.wind_speed_unit
        thread = threading.Thread(
            target=self._worker_weather,
            args=(req_id, location, temp_unit, wind_unit),
            daemon=True,
        )
        thread.start()

    def _worker_search(self, req_id: int, query: str, lang: str) -> None:
        try:
            locations = self.service.search_city(query, language=lang)
            self._result_queue.put((req_id, "search_ok", locations))
        except Exception as exc:
            self._result_queue.put((req_id, "error", exc))

    def _worker_weather(
        self, req_id: int, location: Location, temp_unit: str, wind_unit: str
    ) -> None:
        try:
            report = self.service.get_weather(
                location, temperature_unit=temp_unit, wind_speed_unit=wind_unit
            )
            self._result_queue.put((req_id, "weather_ok", report))
        except Exception as exc:
            self._result_queue.put((req_id, "error", exc))

    def _poll_queue(self) -> None:
        if self._is_closing:
            return
        try:
            while True:
                req_id, kind, payload = self._result_queue.get_nowait()
                self._handle_worker_message(req_id, kind, payload)
        except queue.Empty:
            pass
        if not self._is_closing:
            self._poll_job = self.root.after(self.POLL_INTERVAL_MS, self._poll_queue)

    def _handle_worker_message(self, req_id: int, kind: str, payload: object) -> None:
        if req_id != self._request_seq:
            return  # Ignore stale response from superseded request

        self._in_flight_key = None
        self._set_loading(False)

        if kind == "search_ok":
            locations = payload  # type: ignore[assignment]
            if len(locations) == 1:
                self._hide_banner()
                self._select_location(locations[0])
            else:
                self._show_disambiguation(locations)
        elif kind == "weather_ok":
            report = payload  # type: ignore[assignment]
            self._hide_banner()
            self._current_location = report.location
            self._current_report = report
            self.config.last_city = report.location
            self._save_config_safe()
            self._render_report(report)
            self.refresh_btn.configure(state="normal")
        elif kind == "error":
            self._show_error_message(payload)

    def _show_disambiguation(self, locations: list[Location]) -> None:
        self._disambiguation_candidates = locations
        self.disambig_listbox.delete(0, tk.END)
        for loc in locations:
            self.disambig_listbox.insert(tk.END, loc.display_label)
        self.disambig_listbox.selection_set(0)
        self.disambig_frame.grid()
        self._hide_banner()

    def _on_select_disambiguated(self) -> None:
        selection = self.disambig_listbox.curselection()
        if not selection:
            return
        idx = int(selection[0])
        if 0 <= idx < len(self._disambiguation_candidates):
            chosen = self._disambiguation_candidates[idx]
            self.disambig_frame.grid_remove()
            self._select_location(chosen)

    def _select_location(self, location: Location) -> None:
        self._current_location = location
        self.fetch_weather_for_location(location)

    def _show_error_message(self, exc: object) -> None:
        if isinstance(exc, CityNotFoundError):
            msg = self._tr("err_not_found")
        elif isinstance(exc, NetworkError):
            msg = self._tr("err_timeout") if "timed out" in str(exc).lower() else self._tr("err_network")
        elif isinstance(exc, ApiResponseError):
            msg = f"{self._tr('err_api')} ({exc})"
        else:
            msg = str(exc)
        self._show_banner(msg, kind="error")

    def _render_report(self, report: WeatherReport) -> None:
        lang = self.config.language
        t_unit = self.config.temperature_unit
        w_unit = self.config.wind_speed_unit

        tz_info = f"{report.timezone} ({report.timezone_abbreviation})" if report.timezone_abbreviation else report.timezone
        self.location_label.configure(text=f"{report.location.display_label}  •  {tz_info}")

        cur = report.current
        temp = convert_temperature(cur.temperature, report.temperature_unit, t_unit)
        feels = convert_temperature(cur.apparent_temperature, report.temperature_unit, t_unit)
        wind = convert_wind_speed(cur.wind_speed, report.wind_speed_unit, w_unit)
        code_info = get_weather_code_info(cur.weather_code)

        self.current_icon_label.configure(text=code_info.indicator)
        self.current_temp_label.configure(text=format_temperature(temp, t_unit))
        self.current_desc_label.configure(text=code_info.description(lang))
        self.feels_label.configure(text=f"{self._tr('feels_like')}: {format_temperature(feels, t_unit)}")
        self.humidity_label.configure(text=f"{self._tr('humidity')}: {cur.humidity:.0f}%")
        self.wind_label.configure(text=f"{self._tr('wind')}: {format_wind_speed(wind, w_unit)}")

        city_now = datetime.now(timezone.utc) + timedelta(seconds=report.utc_offset_seconds)
        self.local_time_label.configure(
            text=f"{self._tr('local_time')}: {city_now.strftime('%H:%M')}"
        )

        for idx, card in enumerate(self.day_cards):
            if idx >= len(report.daily_forecasts):
                break
            day = report.daily_forecasts[idx]
            d_info = get_weather_code_info(day.weather_code)
            tmax = convert_temperature(day.temp_max, report.temperature_unit, t_unit)
            tmin = convert_temperature(day.temp_min, report.temperature_unit, t_unit)
            dt = datetime.strptime(day.date_str, "%Y-%m-%d")
            card["day"].configure(text=dt.strftime("%a %d/%m"))
            card["icon"].configure(text=d_info.indicator)
            card["desc"].configure(text=d_info.description(lang))
            card["temp"].configure(
                text=f"{format_temperature(tmin, t_unit, 0)} / {format_temperature(tmax, t_unit, 0)}"
            )

        self.updated_label.configure(
            text=self._tr("last_updated").format(ts=report.fetched_at.strftime("%Y-%m-%d %H:%M:%S"))
        )

    def open_notifications_dialog(self) -> None:
        """Open notification preferences and testing dialog."""
        dlg = tk.Toplevel(self.root)
        dlg.title(self._tr("notif_title"))
        dlg.configure(bg=self._palette.bg)
        dlg.transient(self.root)
        dlg.grab_set()
        dlg.resizable(False, False)

        frame = ttk.Frame(dlg, style="App.TFrame", padding=(16, 14))
        frame.grid(row=0, column=0, sticky="nsew")

        en_var = tk.BooleanVar(value=self.config.notifications_enabled)
        unusual_var = tk.BooleanVar(value=self.config.unusual_alerts_enabled)
        daily_var = tk.BooleanVar(value=self.config.daily_bulletin_enabled)
        auto_var = tk.BooleanVar(value=self.config.background_autostart)
        hour_var = tk.IntVar(value=self.config.daily_bulletin_hour)

        ttk.Checkbutton(frame, text=self._tr("notif_enable"), variable=en_var).grid(row=0, column=0, columnspan=2, sticky="w", pady=3)
        ttk.Checkbutton(frame, text=self._tr("notif_unusual"), variable=unusual_var).grid(row=1, column=0, columnspan=2, sticky="w", pady=3)
        ttk.Checkbutton(frame, text=self._tr("notif_daily"), variable=daily_var).grid(row=2, column=0, columnspan=2, sticky="w", pady=3)

        hour_row = ttk.Frame(frame, style="App.TFrame")
        hour_row.grid(row=3, column=0, columnspan=2, sticky="w", pady=4)
        ttk.Label(hour_row, text=self._tr("notif_hour"), style="App.TLabel").grid(row=0, column=0, padx=(0, 8))
        ttk.Spinbox(hour_row, from_=0, to=23, textvariable=hour_var, width=5).grid(row=0, column=1)

        ttk.Checkbutton(frame, text=self._tr("notif_autostart"), variable=auto_var).grid(row=4, column=0, columnspan=2, sticky="w", pady=3)

        btn_row = ttk.Frame(frame, style="App.TFrame")
        btn_row.grid(row=5, column=0, columnspan=2, sticky="ew", pady=(12, 0))

        def _test_toast() -> None:
            send_windows_toast("Basic Weather App", self._tr("notif_test_sent"))
            self._show_banner(self._tr("notif_test_sent"), kind="info")

        def _check_now() -> None:
            if self._current_report is None:
                self._show_banner(self._tr("notif_no_city"), kind="error")
                return
            alerts = evaluate_unusual_weather(self._current_report, lang=self.config.language)
            if alerts:
                for a in alerts:
                    send_windows_toast(a.title, a.message)
            else:
                b = build_daily_bulletin(self._current_report, lang=self.config.language)
                send_windows_toast(b.title, b.message)

        def _save_and_close() -> None:
            self.config.notifications_enabled = en_var.get()
            self.config.unusual_alerts_enabled = unusual_var.get()
            self.config.daily_bulletin_enabled = daily_var.get()
            self.config.daily_bulletin_hour = max(0, min(23, int(hour_var.get())))
            self.config.background_autostart = auto_var.get()
            self.config.notification_consent_asked = True
            self._save_config_safe()
            sched = TaskSchedulerManager()
            if self.config.notifications_enabled and self.config.background_autostart:
                sched.install_tasks(self.config.daily_bulletin_hour, self.config.daily_bulletin_minute)
            else:
                sched.uninstall_tasks()
            dlg.destroy()

        ttk.Button(btn_row, text=self._tr("notif_test_btn"), style="Secondary.TButton", command=_test_toast).grid(row=0, column=0, padx=(0, 6))
        ttk.Button(btn_row, text=self._tr("notif_check_btn"), style="Secondary.TButton", command=_check_now).grid(row=0, column=1, padx=(0, 6))
        ttk.Button(btn_row, text=self._tr("notif_save_btn"), style="Accent.TButton", command=_save_and_close).grid(row=0, column=2)

    def _on_close(self) -> None:
        self._is_closing = True
        if self._poll_job is not None:
            try:
                self.root.after_cancel(self._poll_job)
            except tk.TclError:
                pass
            self._poll_job = None
        self.service.close()
        self.root.destroy()
