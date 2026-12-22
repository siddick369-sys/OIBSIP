"""Configuration constants and options model for the password generator."""

from dataclasses import dataclass
import string

MIN_LENGTH: int = 4
MAX_LENGTH: int = 128
DEFAULT_LENGTH: int = 16
HISTORY_MAX_SIZE: int = 5

LOWERCASE_CHARS: str = string.ascii_lowercase
UPPERCASE_CHARS: str = string.ascii_uppercase
DIGIT_CHARS: str = string.digits
SPECIAL_CHARS: str = "!@#$%^&*()-_=+[]{};:,.<>?/\\|~"

AMBIGUOUS_CHARS: frozenset[str] = frozenset("0O1lI|`'\"~")


@dataclass(frozen=True)
class PasswordOptions:
    """Configuration options for password generation."""

    length: int = DEFAULT_LENGTH
    use_lowercase: bool = True
    use_uppercase: bool = True
    use_digits: bool = True
    use_special: bool = True
    exclude_ambiguous: bool = False
