"""Cryptographically secure password generation using Python's secrets module."""

import secrets

from .config import PasswordOptions
from .validator import validate_options


def _secure_shuffle(characters: list[str]) -> None:
    """Perform an unbiased Fisher-Yates shuffle in place using secrets.randbelow."""
    for index in range(len(characters) - 1, 0, -1):
        swap_index = secrets.randbelow(index + 1)
        characters[index], characters[swap_index] = characters[swap_index], characters[index]


def generate_password(options: PasswordOptions) -> str:
    """Generate a password satisfying all validated options.

    Guarantees at least one character from each selected category, fills the
    remaining length uniformly from the combined active character pool, and
    shuffles the result with a cryptographically secure Fisher-Yates pass.
    """
    pools = validate_options(options)

    guaranteed_chars = [secrets.choice(pool) for pool in pools.values()]
    combined_pool = "".join(pools.values())

    remaining_count = options.length - len(guaranteed_chars)
    remaining_chars = [secrets.choice(combined_pool) for _ in range(remaining_count)]

    result_chars = guaranteed_chars + remaining_chars
    _secure_shuffle(result_chars)
    return "".join(result_chars)
