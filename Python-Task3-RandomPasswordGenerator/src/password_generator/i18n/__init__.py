"""Internationalization (FR/EN) package."""

from .translations import DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, TRANSLATIONS
from .translator import TranslationError, Translator, normalize_language, validate_translations

__all__ = [
    "DEFAULT_LANGUAGE",
    "SUPPORTED_LANGUAGES",
    "TRANSLATIONS",
    "TranslationError",
    "Translator",
    "normalize_language",
    "validate_translations",
]
