"""Input validation and character pool construction."""

from .config import (
    AMBIGUOUS_CHARS,
    DIGIT_CHARS,
    LOWERCASE_CHARS,
    MAX_LENGTH,
    MIN_LENGTH,
    SPECIAL_CHARS,
    UPPERCASE_CHARS,
    PasswordOptions,
)


class ValidationError(ValueError):
    """Raised when password generation options are invalid or inconsistent."""


def _filter_ambiguous(chars: str, exclude_ambiguous: bool) -> str:
    """Remove ambiguous characters from a character pool when requested."""
    if not exclude_ambiguous:
        return chars
    return "".join(ch for ch in chars if ch not in AMBIGUOUS_CHARS)


def build_character_pools(options: PasswordOptions) -> dict[str, str]:
    """Build active character pools keyed by category name."""
    raw_categories: list[tuple[str, bool, str]] = [
        ("lowercase", options.use_lowercase, LOWERCASE_CHARS),
        ("uppercase", options.use_uppercase, UPPERCASE_CHARS),
        ("digits", options.use_digits, DIGIT_CHARS),
        ("special", options.use_special, SPECIAL_CHARS),
    ]

    pools: dict[str, str] = {}
    for name, enabled, chars in raw_categories:
        if enabled:
            pools[name] = _filter_ambiguous(chars, options.exclude_ambiguous)
    return pools


def validate_pools(pools: dict[str, str], length: int) -> None:
    """Validate character pools and length compatibility."""
    if isinstance(length, bool) or not isinstance(length, int):
        raise ValidationError("Password length must be an integer, not a boolean or other type.")

    if length < MIN_LENGTH or length > MAX_LENGTH:
        raise ValidationError(
            f"Password length must be between {MIN_LENGTH} and {MAX_LENGTH} characters."
        )

    if not pools:
        raise ValidationError("At least one character category must be selected.")

    empty_pools = [name for name, chars in pools.items() if not chars]
    if empty_pools:
        joined = ", ".join(empty_pools)
        raise ValidationError(
            f"Character pool(s) became empty after filtering: {joined}."
        )

    if length < len(pools):
        raise ValidationError(
            f"Password length ({length}) cannot be smaller than the number of "
            f"selected categories ({len(pools)})."
        )


def validate_options(options: PasswordOptions) -> dict[str, str]:
    """Validate PasswordOptions and return the non-empty active character pools."""
    if not isinstance(options, PasswordOptions):
        raise ValidationError("Options must be an instance of PasswordOptions.")

    for flag_name in (
        "use_lowercase",
        "use_uppercase",
        "use_digits",
        "use_special",
        "exclude_ambiguous",
    ):
        if not isinstance(getattr(options, flag_name), bool):
            raise ValidationError(f"Option '{flag_name}' must be a boolean.")

    pools = build_character_pools(options)
    validate_pools(pools, options.length)
    return pools
