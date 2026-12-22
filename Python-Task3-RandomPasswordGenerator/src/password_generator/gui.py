"""Tkinter graphical user interface for Password Generator 2.0."""

from __future__ import annotations

from pathlib import Path
import tkinter as tk
from tkinter import ttk
from typing import Callable

from .branding import SplashScreen, get_icon_path
from .config import (
    DEFAULT_LENGTH,
    HISTORY_MAX_SIZE,
    MAX_LENGTH,
    MIN_LENGTH,
    PasswordOptions,
)
from .generator import generate_password
from .history import PasswordHistory
from .i18n import Translator, normalize_language
from .security.key_derivation import ScryptParams
from .security.master_password import (
    MIN_MASTER_PASSWORD_LENGTH,
    AuthenticationError,
    BruteForceProtector,
    MasterPasswordValidationError,
    change_master_password,
    create_master_password,
    verify_master_password,
)
from .security.paths import StorageError, get_auth_config_path, get_preferences_path
from .security.preferences import (
    load_auto_lock_minutes,
    load_language_preference,
    load_theme_preference,
    save_auto_lock_minutes,
    save_language_preference,
    save_theme_preference,
)
from .security.session import SessionManager, SessionState
from .strength import StrengthAssessment, evaluate_strength
from .themes import THEME_DARK, THEME_LIGHT, ThemePalette, get_palette, normalize_theme
from .validator import ValidationError

_STRENGTH_PROGRESS: dict[str, int] = {
    "Faible": 25,
    "Moyen": 50,
    "Fort": 75,
    "Très fort": 100,
}

_THEME_LABELS: dict[str, str] = {
    THEME_LIGHT: "Light",
    THEME_DARK: "Dark",
}
_LABEL_TO_THEME: dict[str, str] = {label: key for key, label in _THEME_LABELS.items()}

_LANGUAGE_LABELS: dict[str, str] = {
    "fr": "FR",
    "en": "EN",
}
_LABEL_TO_LANGUAGE: dict[str, str] = {label: key for key, label in _LANGUAGE_LABELS.items()}

_AUTO_LOCK_LABELS: dict[int, str] = {
    1: "1 minute",
    5: "5 minutes",
    10: "10 minutes",
    15: "15 minutes",
    0: "Désactivé",
}
_LABEL_TO_MINUTES: dict[str, int] = {label: mins for mins, label in _AUTO_LOCK_LABELS.items()}

_MASK_TEXT = "••••••••••••"


class PasswordGeneratorApp:
    """Main Tkinter application with master password auth, session lock, and auto-lock."""

    def __init__(
        self,
        root: tk.Tk,
        *,
        data_dir: Path | None = None,
        generator_fn: Callable[[PasswordOptions], str] = generate_password,
        strength_fn: Callable[[PasswordOptions], StrengthAssessment] = evaluate_strength,
        kdf_params: ScryptParams | None = None,
        brute_force_protector: BruteForceProtector | None = None,
        language: str | None = None,
    ) -> None:
        self.root = root
        self._data_dir = data_dir
        self._auth_config_path = get_auth_config_path(data_dir)
        self._prefs_path = get_preferences_path(data_dir)
        self._generator_fn = generator_fn
        self._strength_fn = strength_fn
        self._kdf_params = kdf_params
        self._protector = brute_force_protector or BruteForceProtector()

        auth_exists = self._auth_config_path.exists()
        self._session = SessionManager(initialized=auth_exists)
        self._history = PasswordHistory(maxlen=HISTORY_MAX_SIZE)

        self._current_password: str = ""
        self._password_visible: bool = False
        self._history_visibility: list[bool] = []
        self._inactivity_after_id: str | None = None
        self._auto_lock_minutes: int = load_auto_lock_minutes(self._prefs_path)
        self._theme_name: str = load_theme_preference(self._prefs_path)
        self._palette: ThemePalette = get_palette(self._theme_name)
        initial_lang = normalize_language(language) if language is not None else load_language_preference(self._prefs_path)
        self._translator = Translator(initial_lang)
        self._last_status_is_error: bool = False

        # Generator variables
        self.length_var = tk.StringVar(value=str(DEFAULT_LENGTH))
        self.lowercase_var = tk.BooleanVar(value=True)
        self.uppercase_var = tk.BooleanVar(value=True)
        self.digits_var = tk.BooleanVar(value=True)
        self.special_var = tk.BooleanVar(value=True)
        self.exclude_ambiguous_var = tk.BooleanVar(value=False)

        self.output_var = tk.StringVar(value="")
        self.status_var = tk.StringVar(
            value="Configure options and click 'Generate Password'."
        )
        self.strength_level_var = tk.StringVar(value="Strength: —")
        self.strength_detail_var = tk.StringVar(value="")
        self.strength_disclaimer_var = tk.StringVar(value="")
        self.auto_lock_var = tk.StringVar(
            value=_AUTO_LOCK_LABELS.get(self._auto_lock_minutes, "5 minutes")
        )
        self.theme_var = tk.StringVar(
            value=_THEME_LABELS.get(self._theme_name, "Light")
        )
        self.language_var = tk.StringVar(
            value=_LANGUAGE_LABELS.get(self._translator.language, "FR")
        )

        # Auth screen variables
        self.setup_pwd_var = tk.StringVar(value="")
        self.setup_confirm_var = tk.StringVar(value="")
        self.setup_show_var = tk.BooleanVar(value=False)
        self.setup_status_var = tk.StringVar(value="")

        self.unlock_pwd_var = tk.StringVar(value="")
        self.unlock_show_var = tk.BooleanVar(value=False)
        self.unlock_status_var = tk.StringVar(value="")

        self._active_frame: ttk.Frame | None = None
        self._main_frame: ttk.Frame | None = None
        self._main_canvas: tk.Canvas | None = None
        self._main_scrollbar: ttk.Scrollbar | None = None
        self._change_pwd_dialog: tk.Toplevel | None = None

        self._configure_window()
        self._configure_styles()
        self._bind_activity_events()
        self._show_initial_screen()

    def _configure_window(self) -> None:
        self.root.title(self._tr("app.window_title"))
        icon_path = get_icon_path()
        if icon_path.exists():
            try:
                self.root.iconbitmap(default=str(icon_path))
            except tk.TclError:
                pass
        self.root.geometry("700x760")
        self.root.minsize(580, 640)
        self.root.configure(bg="#F5F7FA")
        self.root.protocol("WM_DELETE_WINDOW", self.on_close)
        self.root.columnconfigure(0, weight=1)
        self.root.rowconfigure(0, weight=1)

    def _configure_styles(self) -> None:
        p = self._palette
        self.root.configure(bg=p.bg)
        style = ttk.Style(self.root)
        if "clam" in style.theme_names():
            style.theme_use("clam")

        style.configure("App.TFrame", background=p.bg)
        style.configure("Card.TLabelframe", background=p.card_bg, bordercolor=p.border, padding=12)
        style.configure(
            "Card.TLabelframe.Label",
            background=p.card_bg,
            foreground=p.text,
            font=("Segoe UI", 10, "bold"),
        )
        style.configure("CardInner.TFrame", background=p.card_bg)
        style.configure(
            "Title.TLabel",
            background=p.bg,
            foreground=p.text,
            font=("Segoe UI", 15, "bold"),
        )
        style.configure(
            "Subtitle.TLabel",
            background=p.bg,
            foreground=p.muted,
            font=("Segoe UI", 9),
        )
        style.configure(
            "Body.TLabel",
            background=p.card_bg,
            foreground=p.text,
            font=("Segoe UI", 9),
        )
        style.configure(
            "Error.TLabel",
            background=p.card_bg,
            foreground=p.error,
            font=("Segoe UI", 9),
        )
        style.configure(
            "Muted.TLabel",
            background=p.card_bg,
            foreground=p.muted,
            font=("Segoe UI", 8),
        )
        style.configure(
            "Primary.TButton",
            background=p.primary_bg,
            foreground=p.primary_fg,
            font=("Segoe UI", 10, "bold"),
            padding=(12, 6),
        )
        style.map(
            "Primary.TButton",
            background=[("active", p.primary_active)],
            foreground=[("active", p.primary_fg)],
        )
        style.configure(
            "Action.TButton",
            background=p.button_bg,
            foreground=p.button_fg,
            font=("Segoe UI", 9),
            padding=(8, 4),
        )
        style.map(
            "Action.TButton",
            background=[("active", p.button_active)],
            foreground=[("active", p.button_fg)],
        )
        style.configure(
            "Option.TCheckbutton",
            background=p.card_bg,
            foreground=p.text,
            font=("Segoe UI", 9),
        )
        style.map(
            "Option.TCheckbutton",
            background=[("active", p.card_bg)],
            foreground=[("active", p.text)],
        )
        style.configure(
            "TEntry",
            fieldbackground=p.entry_bg,
            foreground=p.entry_fg,
            insertcolor=p.entry_fg,
        )
        style.map(
            "TEntry",
            fieldbackground=[("readonly", p.entry_readonly_bg)],
            foreground=[("readonly", p.entry_fg)],
        )
        style.configure(
            "TSpinbox",
            fieldbackground=p.entry_bg,
            foreground=p.entry_fg,
            arrowcolor=p.text,
        )
        style.configure(
            "TCombobox",
            fieldbackground=p.entry_bg,
            background=p.button_bg,
            foreground=p.entry_fg,
            arrowcolor=p.text,
        )
        style.configure(
            "TProgressbar",
            troughcolor=p.bar_trough,
            background=p.primary_bg,
            bordercolor=p.border,
        )

    def _strength_color(self, level: str) -> str:
        p = self._palette
        return {
            "Faible": p.strength_weak,
            "Moyen": p.strength_medium,
            "Fort": p.strength_strong,
            "Très fort": p.strength_very_strong,
        }.get(level, p.text)

    def apply_theme(self, theme_name: str, *, persist: bool = True) -> None:
        """Apply Light or Dark theme dynamically without resetting session or fields."""
        normalized = normalize_theme(theme_name)
        self._theme_name = normalized
        self._palette = get_palette(normalized)
        self.theme_var.set(_THEME_LABELS[normalized])
        self._configure_styles()

        if self._main_canvas is not None:
            try:
                if self._main_canvas.winfo_exists():
                    self._main_canvas.configure(bg=self._palette.bg)
            except tk.TclError:
                pass

        if self._change_pwd_dialog is not None:
            try:
                if self._change_pwd_dialog.winfo_exists():
                    self._change_pwd_dialog.configure(bg=self._palette.card_bg)
            except tk.TclError:
                pass

        if hasattr(self, "status_label") and self.status_label.winfo_exists():
            color = self._palette.error if self._last_status_is_error else self._palette.text
            self.status_label.configure(foreground=color)

        if self._session.is_unlocked and hasattr(self, "strength_label"):
            try:
                if self.strength_label.winfo_exists():
                    self._refresh_strength_preview()
            except tk.TclError:
                pass

        if persist:
            try:
                save_theme_preference(self._prefs_path, normalized)
            except (StorageError, ValueError):
                pass

    def _on_theme_selected(self, _event: tk.Event[tk.Misc] | None = None) -> None:
        selected = _LABEL_TO_THEME.get(self.theme_var.get(), THEME_LIGHT)
        self.apply_theme(selected, persist=True)

    def _tr(self, key: str, **kwargs: object) -> str:
        return self._translator.tr(key, **kwargs)

    def apply_language(self, language: str, *, persist: bool = True) -> None:
        """Switch UI language dynamically without resetting session or user data."""
        normalized = normalize_language(language)
        self._close_change_master_dialog()
        self._translator.set_language(normalized)
        self.language_var.set(_LANGUAGE_LABELS[normalized])
        self.root.title(self._tr("app.window_title"))

        if persist:
            try:
                save_language_preference(self._prefs_path, normalized)
            except (StorageError, ValueError):
                pass

        if self._session.state == SessionState.UNINITIALIZED:
            self._show_setup_screen()
        elif not self._session.is_unlocked:
            self._show_unlock_screen()
        else:
            self._show_main_screen()

    def _on_language_selected(self, _event: tk.Event[tk.Misc] | None = None) -> None:
        selected = _LABEL_TO_LANGUAGE.get(self.language_var.get(), "fr")
        self.apply_language(selected, persist=True)

    def _build_language_selector(self, parent: tk.Misc) -> ttk.Combobox:
        ttk.Label(parent, text=self._tr("settings.language"), style="Subtitle.TLabel").pack(
            side="left", padx=(0, 4)
        )
        combo = ttk.Combobox(
            parent,
            textvariable=self.language_var,
            values=list(_LANGUAGE_LABELS.values()),
            state="readonly",
            width=4,
        )
        combo.pack(side="left", padx=(0, 6))
        combo.bind("<<ComboboxSelected>>", self._on_language_selected)
        return combo

    def _build_theme_selector(self, parent: tk.Misc) -> ttk.Combobox:
        ttk.Label(parent, text=self._tr("settings.theme"), style="Subtitle.TLabel").pack(
            side="left", padx=(0, 4)
        )
        combo = ttk.Combobox(
            parent,
            textvariable=self.theme_var,
            values=list(_THEME_LABELS.values()),
            state="readonly",
            width=7,
        )
        combo.pack(side="left", padx=(0, 6))
        combo.bind("<<ComboboxSelected>>", self._on_theme_selected)
        return combo

    def _bind_activity_events(self) -> None:
        for sequence in ("<KeyPress>", "<ButtonPress>", "<Motion>"):
            self.root.bind_all(sequence, self._on_user_activity, add="+")

    def _on_user_activity(self, _event: tk.Event[tk.Misc] | None = None) -> None:
        if self._session.is_unlocked:
            self._reset_inactivity_timer()

    def _cancel_inactivity_timer(self) -> None:
        if self._inactivity_after_id is not None:
            try:
                self.root.after_cancel(self._inactivity_after_id)
            except tk.TclError:
                pass
            self._inactivity_after_id = None

    def _reset_inactivity_timer(self) -> None:
        self._cancel_inactivity_timer()
        if not self._session.is_unlocked or self._auto_lock_minutes <= 0:
            return
        delay_ms = self._auto_lock_minutes * 60 * 1000
        try:
            self._inactivity_after_id = self.root.after(
                delay_ms, self._on_inactivity_timeout
            )
        except tk.TclError:
            self._inactivity_after_id = None

    def _on_inactivity_timeout(self) -> None:
        self._inactivity_after_id = None
        if self._session.is_unlocked:
            self.lock_application(reason="Session locked due to inactivity.")

    def _clear_active_frame(self) -> None:
        try:
            self.root.unbind_all("<MouseWheel>")
        except tk.TclError:
            pass
        if self._active_frame is not None:
            self._active_frame.destroy()
            self._active_frame = None
        self._main_frame = None
        self._main_canvas = None
        self._main_scrollbar = None

    def _show_initial_screen(self) -> None:
        if self._session.state == SessionState.UNINITIALIZED:
            self._show_setup_screen()
        else:
            self._show_unlock_screen()

    # ------------------------------------------------------------------
    # First-time Master Password Setup Screen
    # ------------------------------------------------------------------
    def _show_setup_screen(self) -> None:
        self._clear_active_frame()
        frame = ttk.Frame(self.root, style="App.TFrame", padding=24)
        frame.grid(row=0, column=0, sticky="nsew")
        frame.columnconfigure(0, weight=1)
        self._active_frame = frame

        ttk.Label(frame, text=self._tr("app.title_version"), style="Title.TLabel").grid(
            row=0, column=0, sticky="w"
        )
        ttk.Label(
            frame,
            text=self._tr("setup.subtitle"),
            style="Subtitle.TLabel",
        ).grid(row=1, column=0, sticky="w", pady=(2, 14))

        card = ttk.LabelFrame(frame, text=self._tr("setup.card_title"), style="Card.TLabelframe")
        card.grid(row=2, column=0, sticky="ew")
        card.columnconfigure(0, weight=1)

        ttk.Label(
            card,
            text=self._tr("setup.description", min_len=MIN_MASTER_PASSWORD_LENGTH),
            style="Body.TLabel",
            wraplength=580,
        ).grid(row=0, column=0, sticky="w", pady=(0, 12))

        ttk.Label(card, text=self._tr("setup.password_label"), style="Body.TLabel").grid(
            row=1, column=0, sticky="w"
        )
        self.setup_pwd_entry = ttk.Entry(
            card, textvariable=self.setup_pwd_var, show="•", font=("Segoe UI", 10)
        )
        self.setup_pwd_entry.grid(row=2, column=0, sticky="ew", pady=(2, 8))

        ttk.Label(card, text=self._tr("setup.confirm_label"), style="Body.TLabel").grid(
            row=3, column=0, sticky="w"
        )
        self.setup_confirm_entry = ttk.Entry(
            card, textvariable=self.setup_confirm_var, show="•", font=("Segoe UI", 10)
        )
        self.setup_confirm_entry.grid(row=4, column=0, sticky="ew", pady=(2, 8))

        ttk.Checkbutton(
            card,
            text=self._tr("setup.show_checkbox"),
            variable=self.setup_show_var,
            style="Option.TCheckbutton",
            command=self._toggle_setup_visibility,
        ).grid(row=5, column=0, sticky="w", pady=(0, 10))

        self.create_master_btn = ttk.Button(
            card,
            text=self._tr("setup.create_button"),
            style="Primary.TButton",
            command=self.on_create_master_password,
        )
        self.create_master_btn.grid(row=6, column=0, sticky="w")

        self.setup_status_label = ttk.Label(
            card,
            textvariable=self.setup_status_var,
            style="Error.TLabel",
            wraplength=580,
        )
        self.setup_status_label.grid(row=7, column=0, sticky="w", pady=(10, 0))

        theme_bar = ttk.Frame(frame, style="App.TFrame")
        theme_bar.grid(row=3, column=0, sticky="e", pady=(10, 0))
        self._build_language_selector(theme_bar)
        self._build_theme_selector(theme_bar)

    def _toggle_setup_visibility(self) -> None:
        show_char = "" if self.setup_show_var.get() else "•"
        self.setup_pwd_entry.configure(show=show_char)
        self.setup_confirm_entry.configure(show=show_char)

    def on_create_master_password(self) -> None:
        pwd = self.setup_pwd_var.get()
        confirm = self.setup_confirm_var.get()
        try:
            dek = create_master_password(
                self._auth_config_path, pwd, confirm, params=self._kdf_params
            )
        except (MasterPasswordValidationError, StorageError) as exc:
            self.setup_status_var.set(str(exc))
            return
        except Exception:
            self.setup_status_var.set("Unable to initialize master password configuration.")
            return
        finally:
            self.setup_pwd_var.set("")
            self.setup_confirm_var.set("")

        self._session.mark_initialized()
        self._session.unlock(dek)
        self._show_main_screen()

    # ------------------------------------------------------------------
    # Unlock Screen
    # ------------------------------------------------------------------
    def _show_unlock_screen(self, *, message: str = "") -> None:
        self._clear_active_frame()
        self.unlock_pwd_var.set("")
        self.unlock_status_var.set(message)

        frame = ttk.Frame(self.root, style="App.TFrame", padding=24)
        frame.grid(row=0, column=0, sticky="nsew")
        frame.columnconfigure(0, weight=1)
        self._active_frame = frame

        ttk.Label(frame, text=self._tr("app.title_version"), style="Title.TLabel").grid(
            row=0, column=0, sticky="w"
        )
        ttk.Label(
            frame,
            text=self._tr("unlock.subtitle"),
            style="Subtitle.TLabel",
        ).grid(row=1, column=0, sticky="w", pady=(2, 14))

        card = ttk.LabelFrame(frame, text=self._tr("unlock.card_title"), style="Card.TLabelframe")
        card.grid(row=2, column=0, sticky="ew")
        card.columnconfigure(0, weight=1)

        ttk.Label(card, text=self._tr("unlock.password_label"), style="Body.TLabel").grid(
            row=0, column=0, sticky="w"
        )
        self.unlock_pwd_entry = ttk.Entry(
            card, textvariable=self.unlock_pwd_var, show="•", font=("Segoe UI", 10)
        )
        self.unlock_pwd_entry.grid(row=1, column=0, sticky="ew", pady=(2, 8))
        self.unlock_pwd_entry.bind("<Return>", lambda _e: self.on_unlock())

        ttk.Checkbutton(
            card,
            text=self._tr("unlock.show_checkbox"),
            variable=self.unlock_show_var,
            style="Option.TCheckbutton",
            command=self._toggle_unlock_visibility,
        ).grid(row=2, column=0, sticky="w", pady=(0, 10))

        self.unlock_btn = ttk.Button(
            card, text=self._tr("unlock.button"), style="Primary.TButton", command=self.on_unlock
        )
        self.unlock_btn.grid(row=3, column=0, sticky="w")

        self.unlock_status_label = ttk.Label(
            card,
            textvariable=self.unlock_status_var,
            style="Error.TLabel",
            wraplength=580,
        )
        self.unlock_status_label.grid(row=4, column=0, sticky="w", pady=(10, 0))

        theme_bar = ttk.Frame(frame, style="App.TFrame")
        theme_bar.grid(row=3, column=0, sticky="e", pady=(10, 0))
        self._build_language_selector(theme_bar)
        self._build_theme_selector(theme_bar)

    def _toggle_unlock_visibility(self) -> None:
        show_char = "" if self.unlock_show_var.get() else "•"
        self.unlock_pwd_entry.configure(show=show_char)

    def on_unlock(self) -> None:
        remaining = self._protector.remaining_delay()
        if remaining > 0:
            self.unlock_pwd_var.set("")
            self.unlock_status_var.set(
                f"Too many failed attempts. Please wait {int(remaining) + 1}s before retrying."
            )
            return

        pwd = self.unlock_pwd_var.get()
        self.unlock_pwd_var.set("")
        try:
            dek = verify_master_password(self._auth_config_path, pwd)
        except AuthenticationError:
            delay = self._protector.record_failure()
            if delay > 0:
                self.unlock_status_var.set(
                    f"Authentication failed. Please wait {int(delay)}s before retrying."
                )
            else:
                self.unlock_status_var.set("Authentication failed. Please check your master password.")
            return
        except Exception:
            self.unlock_status_var.set("Authentication failed.")
            return

        self._protector.record_success()
        self._session.unlock(dek)
        self._show_main_screen()

    # ------------------------------------------------------------------
    # Main Generator Screen (Accessible only when UNLOCKED)
    # ------------------------------------------------------------------
    def _show_main_screen(self) -> None:
        if not self._session.is_unlocked:
            self._show_unlock_screen()
            return

        self._clear_active_frame()
        outer = ttk.Frame(self.root, style="App.TFrame")
        outer.grid(row=0, column=0, sticky="nsew")
        outer.columnconfigure(0, weight=1)
        outer.rowconfigure(0, weight=1)
        self._active_frame = outer

        canvas = tk.Canvas(outer, bg=self._palette.bg, highlightthickness=0)
        scrollbar = ttk.Scrollbar(outer, orient="vertical", command=canvas.yview)
        canvas.configure(yscrollcommand=scrollbar.set)
        canvas.grid(row=0, column=0, sticky="nsew")
        scrollbar.grid(row=0, column=1, sticky="ns")
        self._main_canvas = canvas
        self._main_scrollbar = scrollbar

        container = ttk.Frame(canvas, style="App.TFrame", padding=16)
        container.columnconfigure(0, weight=1)
        container.rowconfigure(4, weight=1)
        window_id = canvas.create_window((0, 0), window=container, anchor="nw")
        self._main_frame = container

        def _on_container_configure(_event: tk.Event[tk.Misc]) -> None:
            if canvas.winfo_exists():
                canvas.configure(scrollregion=canvas.bbox("all"))

        def _on_canvas_configure(event: tk.Event[tk.Misc]) -> None:
            if canvas.winfo_exists():
                canvas.itemconfigure(window_id, width=event.width)

        def _on_mousewheel(event: tk.Event[tk.Misc]) -> None:
            if canvas.winfo_exists():
                delta = int(-1 * (event.delta / 120)) if event.delta else 0
                if delta != 0:
                    canvas.yview_scroll(delta, "units")

        container.bind("<Configure>", _on_container_configure)
        canvas.bind("<Configure>", _on_canvas_configure)
        self.root.bind_all("<MouseWheel>", _on_mousewheel, add="+")

        # Header + Security Controls
        header = ttk.Frame(container, style="App.TFrame")
        header.grid(row=0, column=0, sticky="ew", pady=(0, 10))
        header.columnconfigure(0, weight=1)

        title_col = ttk.Frame(header, style="App.TFrame")
        title_col.grid(row=0, column=0, sticky="w")
        ttk.Label(title_col, text=self._tr("app.title"), style="Title.TLabel").pack(
            anchor="w"
        )
        ttk.Label(
            title_col,
            text=self._tr("main.subtitle"),
            style="Subtitle.TLabel",
        ).pack(anchor="w", pady=(2, 0))

        sec_controls = ttk.Frame(header, style="App.TFrame")
        sec_controls.grid(row=0, column=1, sticky="e")

        self.language_combo = self._build_language_selector(sec_controls)
        self.theme_combo = self._build_theme_selector(sec_controls)

        ttk.Label(sec_controls, text=self._tr("settings.autolock"), style="Subtitle.TLabel").pack(
            side="left", padx=(0, 4)
        )
        self.auto_lock_combo = ttk.Combobox(
            sec_controls,
            textvariable=self.auto_lock_var,
            values=list(_AUTO_LOCK_LABELS.values()),
            state="readonly",
            width=11,
        )
        self.auto_lock_combo.pack(side="left", padx=(0, 6))
        self.auto_lock_combo.bind("<<ComboboxSelected>>", self._on_auto_lock_changed)

        self.change_master_btn = ttk.Button(
            sec_controls,
            text=self._tr("main.change_master_button"),
            style="Action.TButton",
            command=self._open_change_master_dialog,
        )
        self.change_master_btn.pack(side="left", padx=(0, 6))

        self.lock_btn = ttk.Button(
            sec_controls,
            text=self._tr("main.lock_button"),
            style="Action.TButton",
            command=lambda: self.lock_application(reason=self._tr("lock.reason_manual")),
        )
        self.lock_btn.pack(side="left")

        # A. Configuration
        config_frame = ttk.LabelFrame(
            container, text=self._tr("config.card_title"), style="Card.TLabelframe"
        )
        config_frame.grid(row=1, column=0, sticky="ew", pady=(0, 10))
        config_frame.columnconfigure(1, weight=1)

        ttk.Label(
            config_frame,
            text=self._tr("config.length_label", min_len=MIN_LENGTH, max_len=MAX_LENGTH),
            style="Body.TLabel",
        ).grid(row=0, column=0, sticky="w", padx=(0, 10), pady=(0, 8))

        self.length_spinbox = ttk.Spinbox(
            config_frame,
            from_=MIN_LENGTH,
            to=MAX_LENGTH,
            textvariable=self.length_var,
            width=8,
            command=self._on_option_changed,
        )
        self.length_spinbox.grid(row=0, column=1, sticky="w", pady=(0, 8))
        self.length_spinbox.bind("<KeyRelease>", lambda _e: self._on_option_changed())

        checks_frame = ttk.Frame(config_frame, style="CardInner.TFrame")
        checks_frame.grid(row=1, column=0, columnspan=2, sticky="ew")
        checks_frame.columnconfigure(0, weight=1)
        checks_frame.columnconfigure(1, weight=1)

        self.lowercase_check = ttk.Checkbutton(
            checks_frame,
            text=self._tr("config.lowercase"),
            variable=self.lowercase_var,
            style="Option.TCheckbutton",
            command=self._on_option_changed,
        )
        self.lowercase_check.grid(row=0, column=0, sticky="w", pady=2)

        self.uppercase_check = ttk.Checkbutton(
            checks_frame,
            text=self._tr("config.uppercase"),
            variable=self.uppercase_var,
            style="Option.TCheckbutton",
            command=self._on_option_changed,
        )
        self.uppercase_check.grid(row=0, column=1, sticky="w", pady=2)

        self.digits_check = ttk.Checkbutton(
            checks_frame,
            text=self._tr("config.digits"),
            variable=self.digits_var,
            style="Option.TCheckbutton",
            command=self._on_option_changed,
        )
        self.digits_check.grid(row=1, column=0, sticky="w", pady=2)

        self.special_check = ttk.Checkbutton(
            checks_frame,
            text=self._tr("config.special"),
            variable=self.special_var,
            style="Option.TCheckbutton",
            command=self._on_option_changed,
        )
        self.special_check.grid(row=1, column=1, sticky="w", pady=2)

        self.ambiguous_check = ttk.Checkbutton(
            checks_frame,
            text=self._tr("config.exclude_ambiguous"),
            variable=self.exclude_ambiguous_var,
            style="Option.TCheckbutton",
            command=self._on_option_changed,
        )
        self.ambiguous_check.grid(row=2, column=0, columnspan=2, sticky="w", pady=(6, 0))

        # B. Generation & Output
        gen_frame = ttk.LabelFrame(
            container, text=self._tr("gen.card_title"), style="Card.TLabelframe"
        )
        gen_frame.grid(row=2, column=0, sticky="ew", pady=(0, 10))
        gen_frame.columnconfigure(0, weight=1)

        output_row = ttk.Frame(gen_frame, style="CardInner.TFrame")
        output_row.grid(row=0, column=0, sticky="ew", pady=(0, 8))
        output_row.columnconfigure(0, weight=1)

        self.password_entry = ttk.Entry(
            output_row,
            textvariable=self.output_var,
            state="readonly",
            show="•",
            font=("Consolas", 11),
        )
        self.password_entry.grid(row=0, column=0, sticky="ew", padx=(0, 8))

        self.toggle_btn = ttk.Button(
            output_row,
            text=self._tr("common.hide") if self._password_visible else self._tr("common.show"),
            style="Action.TButton",
            command=self.toggle_password_visibility,
        )
        self.toggle_btn.grid(row=0, column=1, padx=(0, 6))

        self.copy_btn = ttk.Button(
            output_row,
            text=self._tr("common.copy"),
            style="Action.TButton",
            command=self.copy_current_password,
        )
        self.copy_btn.grid(row=0, column=2)

        btn_row = ttk.Frame(gen_frame, style="CardInner.TFrame")
        btn_row.grid(row=1, column=0, sticky="ew")

        self.generate_btn = ttk.Button(
            btn_row,
            text=self._tr("gen.button"),
            style="Primary.TButton",
            command=self.on_generate,
        )
        self.generate_btn.pack(side="left")

        self.clear_output_btn = ttk.Button(
            btn_row,
            text=self._tr("common.clear"),
            style="Action.TButton",
            command=self.clear_current_password,
        )
        self.clear_output_btn.pack(side="left", padx=(8, 0))

        self.status_label = ttk.Label(
            gen_frame,
            textvariable=self.status_var,
            style="Body.TLabel",
            wraplength=620,
        )
        self.status_label.grid(row=2, column=0, sticky="w", pady=(8, 0))

        # C. Strength Indicator
        strength_frame = ttk.LabelFrame(
            container, text=self._tr("strength.card_title"), style="Card.TLabelframe"
        )
        strength_frame.grid(row=3, column=0, sticky="ew", pady=(0, 10))
        strength_frame.columnconfigure(0, weight=1)

        self.strength_label = ttk.Label(
            strength_frame,
            textvariable=self.strength_level_var,
            style="Body.TLabel",
            font=("Segoe UI", 10, "bold"),
        )
        self.strength_label.grid(row=0, column=0, sticky="w")

        self.strength_bar = ttk.Progressbar(
            strength_frame, orient="horizontal", mode="determinate", maximum=100
        )
        self.strength_bar.grid(row=1, column=0, sticky="ew", pady=(4, 6))

        ttk.Label(
            strength_frame,
            textvariable=self.strength_detail_var,
            style="Muted.TLabel",
            wraplength=620,
        ).grid(row=2, column=0, sticky="w")

        ttk.Label(
            strength_frame,
            textvariable=self.strength_disclaimer_var,
            style="Muted.TLabel",
            wraplength=620,
        ).grid(row=3, column=0, sticky="w", pady=(4, 0))

        # D. Temporary History
        history_frame = ttk.LabelFrame(
            container,
            text=self._tr("history.card_title", max_size=HISTORY_MAX_SIZE),
            style="Card.TLabelframe",
        )
        history_frame.grid(row=4, column=0, sticky="nsew")
        history_frame.columnconfigure(0, weight=1)

        history_header = ttk.Frame(history_frame, style="CardInner.TFrame")
        history_header.grid(row=0, column=0, sticky="ew", pady=(0, 6))
        history_header.columnconfigure(0, weight=1)

        ttk.Label(
            history_header,
            text=self._tr("history.subtitle"),
            style="Muted.TLabel",
        ).grid(row=0, column=0, sticky="w")

        self.clear_history_btn = ttk.Button(
            history_header,
            text=self._tr("history.clear_button"),
            style="Action.TButton",
            command=self.clear_history,
        )
        self.clear_history_btn.grid(row=0, column=1, sticky="e")

        self.history_rows_frame = ttk.Frame(history_frame, style="CardInner.TFrame")
        self.history_rows_frame.grid(row=1, column=0, sticky="nsew")
        self.history_rows_frame.columnconfigure(1, weight=1)
        self._render_history()
        self._refresh_strength_preview()
        self._reset_inactivity_timer()

    def _on_auto_lock_changed(self, _event: tk.Event[tk.Misc] | None = None) -> None:
        minutes = _LABEL_TO_MINUTES.get(self.auto_lock_var.get(), 5)
        self._auto_lock_minutes = minutes
        try:
            save_auto_lock_minutes(self._prefs_path, minutes)
        except StorageError:
            self._set_status("Could not save auto-lock preference.", is_error=True)
        self._reset_inactivity_timer()

    def _close_change_master_dialog(self) -> None:
        if self._main_canvas is not None:
            try:
                if self._main_canvas.winfo_exists():
                    self._main_canvas.configure(bg=self._palette.bg)
            except tk.TclError:
                pass

        if self._change_pwd_dialog is not None:
            try:
                if self._change_pwd_dialog.winfo_exists():
                    self._change_pwd_dialog.grab_release()
                    self._change_pwd_dialog.destroy()
            except tk.TclError:
                pass
            self._change_pwd_dialog = None

    def _open_change_master_dialog(self) -> None:
        if not self._session.is_unlocked:
            return
        if self._change_pwd_dialog is not None and self._change_pwd_dialog.winfo_exists():
            self._change_pwd_dialog.focus_set()
            return

        dialog = tk.Toplevel(self.root)
        self._change_pwd_dialog = dialog
        dialog.title(self._tr("change_pwd.title"))
        dialog.geometry("420x310")
        dialog.resizable(False, False)
        dialog.transient(self.root)
        dialog.grab_set()
        dialog.configure(bg=self._palette.card_bg)
        dialog.protocol("WM_DELETE_WINDOW", self._close_change_master_dialog)

        old_var = tk.StringVar()
        new_var = tk.StringVar()
        confirm_var = tk.StringVar()
        show_var = tk.BooleanVar(value=False)
        msg_var = tk.StringVar()

        body = ttk.Frame(dialog, style="CardInner.TFrame", padding=16)
        body.pack(fill="both", expand=True)
        body.columnconfigure(0, weight=1)

        ttk.Label(body, text=self._tr("change_pwd.current_label"), style="Body.TLabel").grid(
            row=0, column=0, sticky="w"
        )
        old_entry = ttk.Entry(body, textvariable=old_var, show="•")
        old_entry.grid(row=1, column=0, sticky="ew", pady=(2, 8))

        ttk.Label(
            body,
            text=self._tr("change_pwd.new_label", min_len=MIN_MASTER_PASSWORD_LENGTH),
            style="Body.TLabel",
        ).grid(row=2, column=0, sticky="w")
        new_entry = ttk.Entry(body, textvariable=new_var, show="•")
        new_entry.grid(row=3, column=0, sticky="ew", pady=(2, 8))

        ttk.Label(body, text=self._tr("change_pwd.confirm_label"), style="Body.TLabel").grid(
            row=4, column=0, sticky="w"
        )
        confirm_entry = ttk.Entry(body, textvariable=confirm_var, show="•")
        confirm_entry.grid(row=5, column=0, sticky="ew", pady=(2, 8))

        def toggle() -> None:
            ch = "" if show_var.get() else "•"
            old_entry.configure(show=ch)
            new_entry.configure(show=ch)
            confirm_entry.configure(show=ch)

        ttk.Checkbutton(
            body,
            text=self._tr("change_pwd.show_checkbox"),
            variable=show_var,
            style="Option.TCheckbutton",
            command=toggle,
        ).grid(row=6, column=0, sticky="w", pady=(0, 8))

        status_lbl = ttk.Label(
            body, textvariable=msg_var, style="Error.TLabel", wraplength=380
        )
        status_lbl.grid(row=8, column=0, sticky="w", pady=(8, 0))

        def submit() -> None:
            if not self._session.is_unlocked:
                self._close_change_master_dialog()
                return

            remaining = self._protector.remaining_delay()
            if remaining > 0:
                old_var.set("")
                new_var.set("")
                confirm_var.set("")
                msg_var.set(self._tr("unlock.error_wait", seconds=int(remaining) + 1))
                return

            old_p = old_var.get()
            new_p = new_var.get()
            conf_p = confirm_var.get()
            old_var.set("")
            new_var.set("")
            confirm_var.set("")
            try:
                dek = change_master_password(
                    self._auth_config_path,
                    old_p,
                    new_p,
                    conf_p,
                    params=self._kdf_params,
                )
            except AuthenticationError:
                delay = self._protector.record_failure()
                if delay > 0:
                    msg_var.set(
                        f"Authentication failed. Please wait {int(delay)}s before retrying."
                    )
                else:
                    msg_var.set("Authentication failed. Please check your current master password.")
                return
            except (MasterPasswordValidationError, StorageError) as exc:
                msg_var.set(str(exc))
                return
            except Exception:
                msg_var.set("Failed to update master password.")
                return

            self._protector.record_success()
            self._session.unlock(dek)
            self._close_change_master_dialog()
            self._set_status("Master password updated successfully.", is_error=False)

        dialog._submit_fn = submit  # type: ignore[attr-defined]
        dialog._old_var = old_var  # type: ignore[attr-defined]
        dialog._new_var = new_var  # type: ignore[attr-defined]
        dialog._confirm_var = confirm_var  # type: ignore[attr-defined]
        dialog._msg_var = msg_var  # type: ignore[attr-defined]

        ttk.Button(body, text=self._tr("change_pwd.submit_button"), command=submit).grid(
            row=7, column=0, sticky="w"
        )

    def _clear_clipboard_if_owned(self, last_copied: str | None) -> None:
        if not last_copied:
            return
        try:
            current = self.root.clipboard_get()
            if current == last_copied:
                self.root.clipboard_clear()
        except tk.TclError:
            pass

    def lock_application(self, *, reason: str = "Application locked.") -> None:
        """Lock session, close modal dialogs, clear sensitive UI/history/owned clipboard."""
        self._cancel_inactivity_timer()
        self._close_change_master_dialog()
        self._password_visible = False
        self.clear_current_password(quiet=True)
        self._history.clear()
        self._history_visibility.clear()
        last_copied = self._session.lock()
        self._clear_clipboard_if_owned(last_copied)
        self._show_unlock_screen(message=reason)

    def _set_status(self, message: str, *, is_error: bool = False) -> None:
        self._last_status_is_error = is_error
        self.status_var.set(message)
        if hasattr(self, "status_label") and self.status_label.winfo_exists():
            color = self._palette.error if is_error else self._palette.text
            self.status_label.configure(foreground=color)

    def _parse_options(self) -> PasswordOptions:
        raw_length = self.length_var.get().strip()
        if not raw_length:
            raise ValidationError("Please enter a password length.")
        try:
            length = int(raw_length)
        except ValueError as exc:
            raise ValidationError(
                f"Password length must be a whole number between {MIN_LENGTH} and {MAX_LENGTH}."
            ) from exc

        return PasswordOptions(
            length=length,
            use_lowercase=bool(self.lowercase_var.get()),
            use_uppercase=bool(self.uppercase_var.get()),
            use_digits=bool(self.digits_var.get()),
            use_special=bool(self.special_var.get()),
            exclude_ambiguous=bool(self.exclude_ambiguous_var.get()),
        )

    def _on_option_changed(self) -> None:
        self._refresh_strength_preview()

    def _refresh_strength_preview(self) -> None:
        if not self._session.is_unlocked:
            return
        try:
            options = self._parse_options()
            assessment = self._strength_fn(options)
        except ValidationError as exc:
            self.strength_level_var.set("Strength: Invalid configuration")
            self.strength_label.configure(foreground=self._palette.error)
            self.strength_bar["value"] = 0
            self.strength_detail_var.set(str(exc))
            self.strength_disclaimer_var.set("")
            return

        color = self._strength_color(assessment.level)
        progress = _STRENGTH_PROGRESS.get(assessment.level, 0)
        self.strength_level_var.set(
            f"Strength: {assessment.level} (~{assessment.estimated_bits} theoretical bits)"
        )
        self.strength_label.configure(foreground=color)
        self.strength_bar["value"] = progress
        self.strength_detail_var.set(
            f"{assessment.methodology} (Length: {assessment.length}, "
            f"Pool: {assessment.pool_size} chars, Categories: {assessment.active_categories})"
        )
        self.strength_disclaimer_var.set(f"Note: {assessment.limitations}")

    def on_generate(self) -> None:
        """Validate options, generate a password, update strength and history."""
        if not self._session.is_unlocked:
            return
        self._reset_inactivity_timer()
        try:
            options = self._parse_options()
            password = self._generator_fn(options)
        except ValidationError as exc:
            self.clear_current_password(quiet=True)
            self._set_status(str(exc), is_error=True)
            self._refresh_strength_preview()
            return
        except Exception:
            self.clear_current_password(quiet=True)
            self._set_status(
                "An unexpected error occurred while generating the password.",
                is_error=True,
            )
            return

        self._current_password = password
        self.output_var.set(password)
        self._history.add(password)
        self._history_visibility = [False] * len(self._history)
        self._render_history()
        self._refresh_strength_preview()
        self._set_status("New password generated.", is_error=False)

    def toggle_password_visibility(self) -> None:
        """Toggle masking of the currently displayed password."""
        self._password_visible = not self._password_visible
        if self._password_visible:
            self.password_entry.configure(show="")
            self.toggle_btn.configure(text=self._tr("common.hide"))
        else:
            self.password_entry.configure(show="•")
            self.toggle_btn.configure(text=self._tr("common.show"))

    def clear_current_password(self, *, quiet: bool = False) -> None:
        """Clear the currently displayed password from the UI state."""
        self._current_password = ""
        self.output_var.set("")
        if not quiet:
            self._set_status("Displayed password cleared.", is_error=False)

    def copy_text_to_clipboard(self, text: str) -> bool:
        """Copy text to the Tkinter clipboard with explicit TclError handling."""
        if not self._session.is_unlocked:
            return False
        if not text:
            self._set_status("No password available to copy.", is_error=True)
            return False
        try:
            self.root.clipboard_clear()
            self.root.clipboard_append(text)
            self.root.update()
        except tk.TclError:
            self._set_status(self._tr("clipboard.error"), is_error=True)
            return False

        self._session.record_clipboard_copy(text)
        self._set_status(self._tr("clipboard.copied"), is_error=False)
        return True

    def copy_current_password(self) -> bool:
        return self.copy_text_to_clipboard(self._current_password)

    def _toggle_history_entry(self, index: int) -> None:
        if 0 <= index < len(self._history_visibility):
            self._history_visibility[index] = not self._history_visibility[index]
            self._render_history()

    def _copy_history_entry(self, index: int) -> bool:
        items = self._history.items()
        if 0 <= index < len(items):
            return self.copy_text_to_clipboard(items[index])
        return False

    def clear_history(self) -> None:
        self._history.clear()
        self._history_visibility = []
        self._render_history()
        self._set_status("Temporary history cleared.", is_error=False)

    def _render_history(self) -> None:
        if not hasattr(self, "history_rows_frame") or not self.history_rows_frame.winfo_exists():
            return
        for child in self.history_rows_frame.winfo_children():
            child.destroy()

        items = self._history.items()
        if not items:
            ttk.Label(
                self.history_rows_frame,
                text=self._tr("history.empty"),
                style="Muted.TLabel",
            ).grid(row=0, column=0, sticky="w", pady=4)
            return

        if len(self._history_visibility) != len(items):
            self._history_visibility = [False] * len(items)

        for display_idx, store_idx in enumerate(range(len(items) - 1, -1, -1)):
            pwd = items[store_idx]
            is_visible = self._history_visibility[store_idx]
            shown_text = pwd if is_visible else _MASK_TEXT

            ttk.Label(
                self.history_rows_frame,
                text=f"#{display_idx + 1}",
                style="Muted.TLabel",
                width=3,
            ).grid(row=display_idx, column=0, sticky="w", padx=(0, 6), pady=2)

            ttk.Label(
                self.history_rows_frame,
                text=shown_text,
                style="Body.TLabel",
                font=("Consolas", 9),
            ).grid(row=display_idx, column=1, sticky="w", pady=2)

            ttk.Button(
                self.history_rows_frame,
                text=self._tr("common.hide") if is_visible else self._tr("common.show"),
                style="Action.TButton",
                command=lambda idx=store_idx: self._toggle_history_entry(idx),
            ).grid(row=display_idx, column=2, padx=(6, 4), pady=2)

            ttk.Button(
                self.history_rows_frame,
                text=self._tr("common.copy"),
                style="Action.TButton",
                command=lambda idx=store_idx: self._copy_history_entry(idx),
            ).grid(row=display_idx, column=3, pady=2)

    def on_close(self) -> None:
        """Clear sensitive in-memory state, owned clipboard, timers, dialogs, and close."""
        self._cancel_inactivity_timer()
        self._close_change_master_dialog()
        self._password_visible = False
        self.clear_current_password(quiet=True)
        self._history.clear()
        self._history_visibility.clear()
        last_copied = self._session.lock()
        self._clear_clipboard_if_owned(last_copied)
        self.root.destroy()


def launch_app() -> None:
    """Create the Tk root window, show lightweight splash, and start event loop."""
    root = tk.Tk()
    app = PasswordGeneratorApp(root)
    SplashScreen(
        root,
        title=app._tr("app.title_version"),
        palette=app._palette,
        duration_ms=700,
    )
    root.mainloop()
