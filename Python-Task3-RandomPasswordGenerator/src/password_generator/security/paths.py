"""User data paths and atomic file I/O utilities (PyInstaller-compatible)."""

from __future__ import annotations

import getpass
import os
from pathlib import Path
import subprocess
import tempfile

APP_DIR_NAME = "PasswordGenerator"
MAX_CONFIG_FILE_BYTES = 64 * 1024
MAX_ENCRYPTED_FILE_BYTES = 1024 * 1024


class StorageError(OSError):
    """Raised when reading or writing security/user files fails."""


def get_user_data_dir(base_dir: Path | None = None) -> Path:
    """Return the user data directory under %LOCALAPPDATA%\\PasswordGenerator.

    Never resolves inside PyInstaller's temporary _MEIPASS directory.
    """
    if base_dir is not None:
        return Path(base_dir)

    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        return Path(local_app_data) / APP_DIR_NAME
    return Path.home() / "AppData" / "Local" / APP_DIR_NAME


def _harden_windows_acl(directory: Path) -> None:
    """Best-effort restriction of directory ACLs to SYSTEM, Administrators, and current user."""
    if os.name != "nt":
        return
    try:
        user = getpass.getuser()
        if not user:
            return
        subprocess.run(
            [
                "icacls",
                str(directory),
                "/inheritance:r",
                "/grant:r",
                "*S-1-5-18:(OI)(CI)F",
                "*S-1-5-32-544:(OI)(CI)F",
                f"{user}:(OI)(CI)F",
            ],
            capture_output=True,
            check=False,
            timeout=5,
        )
    except (OSError, subprocess.SubprocessError):
        pass


def ensure_secure_dir(directory: Path) -> Path:
    """Create directory if missing and apply restrictive permissions when supported."""
    try:
        created = not directory.exists()
        directory.mkdir(parents=True, exist_ok=True)
        if os.name != "nt":
            os.chmod(directory, 0o700)
        elif created:
            _harden_windows_acl(directory)
    except OSError as exc:
        raise StorageError(f"Unable to prepare directory '{directory}': {exc}") from exc
    return directory


def get_security_dir(base_dir: Path | None = None) -> Path:
    return ensure_secure_dir(get_user_data_dir(base_dir) / "security")


def get_auth_config_path(base_dir: Path | None = None) -> Path:
    return get_security_dir(base_dir) / "auth_config.json"


def get_preferences_path(base_dir: Path | None = None) -> Path:
    return ensure_secure_dir(get_user_data_dir(base_dir)) / "preferences.json"


def get_vault_dir(base_dir: Path | None = None) -> Path:
    return ensure_secure_dir(get_user_data_dir(base_dir) / "vault")


def atomic_write_bytes(target: Path, data: bytes) -> None:
    """Write bytes atomically using a temporary file in the same directory."""
    ensure_secure_dir(target.parent)
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=target.parent,
            prefix=f".{target.name}.",
            suffix=".tmp",
            delete=False,
        ) as handle:
            tmp_path = Path(handle.name)
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        if os.name != "nt":
            os.chmod(tmp_path, 0o600)
        os.replace(tmp_path, target)
    except OSError as exc:
        if tmp_path is not None and tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass
        raise StorageError(f"Atomic write failed for '{target.name}': {exc}") from exc


def atomic_write_text(target: Path, content: str, encoding: str = "utf-8") -> None:
    """Write UTF-8 text atomically."""
    atomic_write_bytes(target, content.encode(encoding))


def read_bounded_bytes(target: Path, max_bytes: int) -> bytes:
    """Read raw bytes after enforcing an upper size limit, guarding concurrent growth."""
    try:
        size = target.stat().st_size
        if size > max_bytes:
            raise StorageError(
                f"File '{target.name}' exceeds maximum allowed size ({max_bytes} bytes)."
            )
        with target.open("rb") as handle:
            data = handle.read(max_bytes + 1)
        if len(data) > max_bytes:
            raise StorageError(
                f"File '{target.name}' exceeds maximum allowed size ({max_bytes} bytes)."
            )
        return data
    except OSError as exc:
        raise StorageError(f"Unable to read '{target.name}': {exc}") from exc


def read_bounded_text(target: Path, max_bytes: int, encoding: str = "utf-8") -> str:
    """Read a text file after enforcing an upper size limit."""
    try:
        return read_bounded_bytes(target, max_bytes).decode(encoding)
    except UnicodeDecodeError as exc:
        raise StorageError(f"File '{target.name}' is not valid {encoding}.") from exc
