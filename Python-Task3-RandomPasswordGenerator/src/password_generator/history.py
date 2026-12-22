"""In-memory bounded temporary history for generated passwords."""

from collections import deque

from .config import HISTORY_MAX_SIZE


class PasswordHistory:
    """Stores up to HISTORY_MAX_SIZE (5) recent passwords in memory only."""

    def __init__(self, maxlen: int = HISTORY_MAX_SIZE) -> None:
        if isinstance(maxlen, bool) or not isinstance(maxlen, int) or maxlen <= 0:
            raise ValueError("maxlen must be a positive integer.")
        self._items: deque[str] = deque(maxlen=maxlen)

    def add(self, password: str) -> None:
        """Append a non-empty password string to the in-memory history."""
        if not isinstance(password, str) or not password:
            raise ValueError("Password must be a non-empty string.")
        self._items.append(password)

    def items(self) -> tuple[str, ...]:
        """Return an immutable snapshot of stored passwords (oldest to newest)."""
        return tuple(self._items)

    def clear(self) -> None:
        """Clear all entries from the in-memory history."""
        self._items.clear()

    def __len__(self) -> int:
        return len(self._items)
