"""Master password creation, verification, brute-force throttling, and rotation."""

from __future__ import annotations

import hmac
from pathlib import Path
import secrets
import time
from typing import Callable

from .auth_config import (
    AUTH_ALGORITHM_ID,
    AUTH_CONFIG_VERSION,
    AuthConfig,
    ConfigFormatError,
    load_auth_config,
    save_auth_config,
)
from .encryption import CryptoError, decrypt_bytes, encrypt_bytes, generate_dek
from .key_derivation import ScryptParams, derive_auth_and_kek
from .paths import MAX_CONFIG_FILE_BYTES, StorageError, atomic_write_bytes, read_bounded_bytes

MIN_MASTER_PASSWORD_LENGTH = 12
MAX_MASTER_PASSWORD_LENGTH = 256
DEK_ASSOCIATED_DATA = b"oibsip-pwgen-dek-v1"
SALT_SIZE = 32


class MasterPasswordValidationError(ValueError):
    """Raised when a new master password fails policy checks."""


class AuthenticationError(ValueError):
    """Generic authentication failure that avoids leaking internal details."""


class BruteForceProtector:
    """Progressive in-memory backoff after consecutive failed unlock attempts.

    Limitation: state lives in memory only and resets if the process restarts.
    """

    def __init__(
        self,
        *,
        clock: Callable[[], float] = time.monotonic,
        free_attempts: int = 2,
        max_delay_seconds: float = 15.0,
    ) -> None:
        self._clock = clock
        self._free_attempts = free_attempts
        self._max_delay = max_delay_seconds
        self._failures = 0
        self._blocked_until = 0.0

    @property
    def failures(self) -> int:
        return self._failures

    def remaining_delay(self) -> float:
        remaining = self._blocked_until - self._clock()
        return max(0.0, remaining)

    def record_failure(self) -> float:
        self._failures += 1
        if self._failures <= self._free_attempts:
            return 0.0
        exponent = self._failures - self._free_attempts - 1
        delay = min(self._max_delay, float(2**exponent))
        self._blocked_until = self._clock() + delay
        return delay

    def record_success(self) -> None:
        self._failures = 0
        self._blocked_until = 0.0


def validate_new_master_password(password: str, confirmation: str) -> None:
    """Enforce master password policy (min 12 chars, non-whitespace, matching)."""
    if not isinstance(password, str) or not isinstance(confirmation, str):
        raise MasterPasswordValidationError("Master password must be a string.")
    if not password or not password.strip():
        raise MasterPasswordValidationError(
            "Master password cannot be empty or consist only of spaces."
        )
    if len(password) < MIN_MASTER_PASSWORD_LENGTH:
        raise MasterPasswordValidationError(
            f"Master password must be at least {MIN_MASTER_PASSWORD_LENGTH} characters long."
        )
    if len(password) > MAX_MASTER_PASSWORD_LENGTH:
        raise MasterPasswordValidationError(
            f"Master password cannot exceed {MAX_MASTER_PASSWORD_LENGTH} characters."
        )
    if password != confirmation:
        raise MasterPasswordValidationError("Master password confirmation does not match.")


def create_master_password(
    config_path: Path,
    password: str,
    confirmation: str,
    *,
    params: ScryptParams | None = None,
) -> bytes:
    """Initialize master password configuration with a random DEK protected by KEK."""
    validate_new_master_password(password, confirmation)
    kdf_params = params or ScryptParams()
    kdf_params.validate()

    salt = secrets.token_bytes(SALT_SIZE)
    dek = generate_dek()
    auth_key, kek = derive_auth_and_kek(password, salt, kdf_params)
    nonce, wrapped_dek = encrypt_bytes(kek, dek, associated_data=DEK_ASSOCIATED_DATA)

    config = AuthConfig(
        version=AUTH_CONFIG_VERSION,
        algorithm=AUTH_ALGORITHM_ID,
        kdf_params=kdf_params,
        salt=salt,
        auth_verifier=auth_key,
        wrapped_dek_nonce=nonce,
        wrapped_dek_ciphertext=wrapped_dek,
    )
    save_auth_config(config_path, config)
    return dek


def verify_master_password(config_path: Path, password: str) -> bytes:
    """Verify master password and unwrap the session DEK.

    Raises a generic AuthenticationError on any failure.
    """
    if not isinstance(password, str) or not password:
        raise AuthenticationError("Invalid master password or configuration.")

    try:
        config = load_auth_config(config_path)
    except (StorageError, ConfigFormatError) as exc:
        raise AuthenticationError("Invalid master password or configuration.") from exc

    auth_key, kek = derive_auth_and_kek(password, config.salt, config.kdf_params)
    verifier_ok = hmac.compare_digest(auth_key, config.auth_verifier)
    try:
        dek = decrypt_bytes(
            kek,
            config.wrapped_dek_nonce,
            config.wrapped_dek_ciphertext,
            associated_data=DEK_ASSOCIATED_DATA,
        )
    except CryptoError as exc:
        raise AuthenticationError("Invalid master password or configuration.") from exc

    if not verifier_ok:
        raise AuthenticationError("Invalid master password or configuration.")
    return dek


def change_master_password(
    config_path: Path,
    old_password: str,
    new_password: str,
    new_confirmation: str,
    *,
    params: ScryptParams | None = None,
) -> bytes:
    """Rotate master password atomically while preserving the existing DEK."""
    validate_new_master_password(new_password, new_confirmation)

    try:
        previous_raw = read_bounded_bytes(config_path, MAX_CONFIG_FILE_BYTES)
    except StorageError as exc:
        raise AuthenticationError("Unable to access existing authentication configuration.") from exc

    dek = verify_master_password(config_path, old_password)

    kdf_params = params or ScryptParams()
    kdf_params.validate()
    new_salt = secrets.token_bytes(SALT_SIZE)
    new_auth_key, new_kek = derive_auth_and_kek(new_password, new_salt, kdf_params)
    new_nonce, new_wrapped_dek = encrypt_bytes(
        new_kek, dek, associated_data=DEK_ASSOCIATED_DATA
    )

    # Verify in-memory consistency before writing to disk.
    unwrapped_check = decrypt_bytes(
        new_kek, new_nonce, new_wrapped_dek, associated_data=DEK_ASSOCIATED_DATA
    )
    if not hmac.compare_digest(unwrapped_check, dek):
        raise CryptoError("In-memory DEK re-wrapping consistency check failed.")

    new_config = AuthConfig(
        version=AUTH_CONFIG_VERSION,
        algorithm=AUTH_ALGORITHM_ID,
        kdf_params=kdf_params,
        salt=new_salt,
        auth_verifier=new_auth_key,
        wrapped_dek_nonce=new_nonce,
        wrapped_dek_ciphertext=new_wrapped_dek,
    )

    try:
        save_auth_config(config_path, new_config)
        verified_dek = verify_master_password(config_path, new_password)
        if not hmac.compare_digest(verified_dek, dek):
            raise CryptoError("Post-write verification mismatch.")
    except Exception:
        atomic_write_bytes(config_path, previous_raw)
        raise

    return dek
