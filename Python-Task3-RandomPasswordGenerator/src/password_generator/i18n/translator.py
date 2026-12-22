"""Translation helper and catalog consistency validator."""

from __future__ import annotations

from .translations import DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TRANSLATIONS


class TranslationError(KeyError):
    """Raised when a translation key is missing or catalog consistency fails."""


def normalize_language(language: object) -> str:
    """Return a supported language code ('fr' or 'en'), defaulting to 'fr'."""
    if isinstance(language, str):
        candidate = language.strip().lower()
        if candidate in SUPPORTED_LANGUAGES:
            return candidate
    return DEFAULT_LANGUAGE


def validate_translations() -> None:
    """Verify all supported languages share identical non-empty keys."""
    if set(TRANSLATIONS.keys()) != set(SUPPORTED_LANGUAGES):
        raise TranslationError("TRANSLATIONS languages do not match SUPPORTED_LANGUAGES.")
    base_keys = set(TRANSLATIONS[DEFAULT_LANGUAGE].keys())
    for lang, catalog in TRANSLATIONS.items():
        if set(catalog.keys()) != base_keys:
            raise TranslationError(f"Key mismatch detected for language '{lang}'.")
        for key, value in catalog.items():
            if not isinstance(value, str) or not value.strip():
                raise TranslationError(f"Empty translation value for '{lang}.{key}'.")


class Translator:
    """Stateful translator supporting dynamic language switching."""

    def __init__(self, language: str = DEFAULT_LANGUAGE) -> None:
        self._language = normalize_language(language)

    @property
    def language(self) -> str:
        return self._language

    def set_language(self, language: str) -> str:
        self._language = normalize_language(language)
        return self._language

    def tr(self, key: str, **kwargs: object) -> str:
        catalog = TRANSLATIONS.get(self._language, TRANSLATIONS[DEFAULT_LANGUAGE])
        template = catalog.get(key)
        if template is None:
            template = TRANSLATIONS[DEFAULT_LANGUAGE].get(key)
        if template is None:
            return f"[{key}]"
        if kwargs:
            return template.format(**kwargs)
        return template
