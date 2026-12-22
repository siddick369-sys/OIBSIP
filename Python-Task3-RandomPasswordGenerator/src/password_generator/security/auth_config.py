"""Versioned authentication configuration with strict schema validation."""

from __future__ import annotations

import base64
import binascii
from dataclasses import dataclass
import json
from pathlib import Path

from .encryption import AES_KEY_SIZE, GCM_NONCE_SIZE, GCM_TAG_SIZE
from .key_derivation import MAX_SALT_BYTES, MIN_SALT_BYTES, KeyDerivationError, ScryptParams
from .paths import MAX_CONFIG_FILE_BYTES, atomic_write_text, read_bounded_text

AUTH_CONFIG_VERSION = 1
AUTH_ALGORITHM_ID = "scrypt-hkdf-sha256-aes256gcm"
AUTH_VERIFIER_SIZE = 32
WRAPPED_DEK_SIZE = AES_KEY_SIZE + GCM_TAG_SIZE


class ConfigFormatError(ValueError):
    """Raised when auth_config.json has an unsupported version or invalid schema."""


def _b64_encode(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _b64_decode(value: object, field_name: str, min_len: int, max_len: int) -> bytes:
    if not isinstance(value, str) or not value:
        raise ConfigFormatError(f"Field '{field_name}' must be a non-empty base64 string.")
    try:
        decoded = base64.b64decode(value.encode("ascii"), validate=True)
    except (binascii.Error, UnicodeEncodeError) as exc:
        raise ConfigFormatError(f"Field '{field_name}' is not valid base64.") from exc
    if not (min_len <= len(decoded) <= max_len):
        raise ConfigFormatError(f"Field '{field_name}' has invalid decoded length.")
    return decoded


@dataclass(frozen=True)
class AuthConfig:
    """Versioned master-password verifier and KEK-protected DEK configuration."""

    version: int
    algorithm: str
    kdf_params: ScryptParams
    salt: bytes
    auth_verifier: bytes
    wrapped_dek_nonce: bytes
    wrapped_dek_ciphertext: bytes

    def to_dict(self) -> dict[str, object]:
        return {
            "version": self.version,
            "algorithm": self.algorithm,
            "kdf_params": self.kdf_params.to_dict(),
            "salt": _b64_encode(self.salt),
            "auth_verifier": _b64_encode(self.auth_verifier),
            "wrapped_dek_nonce": _b64_encode(self.wrapped_dek_nonce),
            "wrapped_dek_ciphertext": _b64_encode(self.wrapped_dek_ciphertext),
        }

    @classmethod
    def from_dict(cls, data: object) -> AuthConfig:
        if not isinstance(data, dict):
            raise ConfigFormatError("Auth config must be a JSON object.")

        version = data.get("version")
        if isinstance(version, bool) or version != AUTH_CONFIG_VERSION:
            raise ConfigFormatError(f"Unsupported auth config version: {version!r}.")

        algorithm = data.get("algorithm")
        if algorithm != AUTH_ALGORITHM_ID:
            raise ConfigFormatError(f"Unsupported auth algorithm: {algorithm!r}.")

        try:
            kdf_params = ScryptParams.from_dict(data.get("kdf_params"))
        except KeyDerivationError as exc:
            raise ConfigFormatError(str(exc)) from exc

        salt = _b64_decode(data.get("salt"), "salt", MIN_SALT_BYTES, MAX_SALT_BYTES)
        auth_verifier = _b64_decode(
            data.get("auth_verifier"),
            "auth_verifier",
            AUTH_VERIFIER_SIZE,
            AUTH_VERIFIER_SIZE,
        )
        wrapped_dek_nonce = _b64_decode(
            data.get("wrapped_dek_nonce"),
            "wrapped_dek_nonce",
            GCM_NONCE_SIZE,
            GCM_NONCE_SIZE,
        )
        wrapped_dek_ciphertext = _b64_decode(
            data.get("wrapped_dek_ciphertext"),
            "wrapped_dek_ciphertext",
            WRAPPED_DEK_SIZE,
            WRAPPED_DEK_SIZE,
        )

        return cls(
            version=version,
            algorithm=algorithm,
            kdf_params=kdf_params,
            salt=salt,
            auth_verifier=auth_verifier,
            wrapped_dek_nonce=wrapped_dek_nonce,
            wrapped_dek_ciphertext=wrapped_dek_ciphertext,
        )


def load_auth_config(config_path: Path) -> AuthConfig:
    """Load and strictly validate AuthConfig from disk."""
    raw_text = read_bounded_text(config_path, MAX_CONFIG_FILE_BYTES)
    try:
        parsed = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise ConfigFormatError("Auth config is not valid JSON.") from exc
    return AuthConfig.from_dict(parsed)


def save_auth_config(config_path: Path, config: AuthConfig) -> None:
    """Atomically persist AuthConfig as formatted JSON."""
    serialized = json.dumps(config.to_dict(), indent=2)
    atomic_write_text(config_path, serialized)
