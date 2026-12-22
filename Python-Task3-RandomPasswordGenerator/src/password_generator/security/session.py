"""Session state management, locking, and conditional clipboard tracking."""

from __future__ import annotations

from enum import Enum

from .encryption import AES_KEY_SIZE


class SessionState(str, Enum):
    """Lifecycle states of an application security session."""

    UNINITIALIZED = "UNINITIALIZED"
    LOCKED = "LOCKED"
    UNLOCKED = "UNLOCKED"


class SessionError(RuntimeError):
    """Raised when accessing session secrets while locked."""


class SessionManager:
    """Manages unlocked DEK lifetime and safe lock transitions in memory."""

    def __init__(self, *, initialized: bool = False) -> None:
        self._state = SessionState.LOCKED if initialized else SessionState.UNINITIALIZED
        self._dek: bytearray | None = None
        self._last_copied_password: str | None = None

    @property
    def state(self) -> SessionState:
        return self._state

    @property
    def is_unlocked(self) -> bool:
        return self._state == SessionState.UNLOCKED and self._dek is not None

    def mark_initialized(self) -> None:
        if self._state == SessionState.UNINITIALIZED:
            self._state = SessionState.LOCKED

    def unlock(self, dek: bytes) -> None:
        if not isinstance(dek, (bytes, bytearray)) or len(dek) != AES_KEY_SIZE:
            raise ValueError("Session DEK must be 32 bytes.")
        self._clear_dek()
        self._dek = bytearray(dek)
        self._state = SessionState.UNLOCKED

    def get_dek(self) -> bytes:
        if not self.is_unlocked or self._dek is None:
            raise SessionError("Session is locked.")
        return bytes(self._dek)

    def record_clipboard_copy(self, password: str) -> None:
        self._last_copied_password = password

    def lock(self) -> str | None:
        """Lock the session, zero out DEK bytearray best-effort, and return last copied password."""
        self._clear_dek()
        copied = self._last_copied_password
        self._last_copied_password = None
        if self._state != SessionState.UNINITIALIZED:
            self._state = SessionState.LOCKED
        return copied

    def _clear_dek(self) -> None:
        if self._dek is not None:
            for idx in range(len(self._dek)):
                self._dek[idx] = 0
            self._dek.clear()
            self._dek = None
