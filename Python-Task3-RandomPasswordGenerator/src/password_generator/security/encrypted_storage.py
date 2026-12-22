"""Versioned authenticated encrypted storage container for sensitive data."""

from __future__ import annotations

import base64
import binascii
import json
from pathlib import Path
import secrets

from .encryption import AES_KEY_SIZE, GCM_NONCE_SIZE, GCM_TAG_SIZE, CryptoError, decrypt_bytes, encrypt_bytes
from .paths import MAX_ENCRYPTED_FILE_BYTES, atomic_write_text, read_bounded_text

STORAGE_FORMAT_VERSION = 1
STORAGE_ALGORITHM = "AES-256-GCM"
CONTEXT_SALT_SIZE = 16


class EncryptedStorageError(ValueError):
    """Raised when an encrypted storage file is corrupted or unsupported."""


def _b64_encode(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _b64_decode(value: object, field_name: str, min_len: int, max_len: int) -> bytes:
    if not isinstance(value, str) or not value:
        raise EncryptedStorageError(f"Field '{field_name}' must be a non-empty base64 string.")
    try:
        decoded = base64.b64decode(value.encode("ascii"), validate=True)
    except (binascii.Error, UnicodeEncodeError) as exc:
        raise EncryptedStorageError(f"Field '{field_name}' is not valid base64.") from exc
    if not (min_len <= len(decoded) <= max_len):
        raise EncryptedStorageError(f"Field '{field_name}' has invalid decoded length.")
    return decoded


def save_encrypted_payload(path: Path, dek: bytes, payload: bytes) -> None:
    """Encrypt payload with AES-256-GCM using DEK and write atomically."""
    if not isinstance(dek, (bytes, bytearray)) or len(dek) != AES_KEY_SIZE:
        raise EncryptedStorageError("DEK must be 32 bytes.")
    if not isinstance(payload, (bytes, bytearray)):
        raise EncryptedStorageError("Payload must be bytes.")

    salt = secrets.token_bytes(CONTEXT_SALT_SIZE)
    aad = f"v{STORAGE_FORMAT_VERSION}:{STORAGE_ALGORITHM}".encode("ascii") + salt
    nonce, ciphertext = encrypt_bytes(bytes(dek), bytes(payload), associated_data=aad)

    envelope = {
        "version": STORAGE_FORMAT_VERSION,
        "algorithm": STORAGE_ALGORITHM,
        "kdf_params": {"key_type": "dek-aes-256-gcm"},
        "salt": _b64_encode(salt),
        "nonce": _b64_encode(nonce),
        "ciphertext": _b64_encode(ciphertext),
    }
    atomic_write_text(path, json.dumps(envelope, indent=2))


def load_encrypted_payload(path: Path, dek: bytes) -> bytes:
    """Load, validate, decrypt, and authenticate an encrypted payload file."""
    if not isinstance(dek, (bytes, bytearray)) or len(dek) != AES_KEY_SIZE:
        raise EncryptedStorageError("DEK must be 32 bytes.")

    raw_text = read_bounded_text(path, MAX_ENCRYPTED_FILE_BYTES)
    try:
        data = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise EncryptedStorageError("Encrypted container is not valid JSON.") from exc

    if not isinstance(data, dict):
        raise EncryptedStorageError("Encrypted container must be a JSON object.")

    version = data.get("version")
    if isinstance(version, bool) or version != STORAGE_FORMAT_VERSION:
        raise EncryptedStorageError(f"Unsupported storage version: {version!r}.")

    algorithm = data.get("algorithm")
    if algorithm != STORAGE_ALGORITHM:
        raise EncryptedStorageError(f"Unsupported storage algorithm: {algorithm!r}.")

    if not isinstance(data.get("kdf_params"), dict):
        raise EncryptedStorageError("Missing or invalid kdf_params metadata.")

    salt = _b64_decode(data.get("salt"), "salt", CONTEXT_SALT_SIZE, 64)
    nonce = _b64_decode(data.get("nonce"), "nonce", GCM_NONCE_SIZE, GCM_NONCE_SIZE)
    ciphertext = _b64_decode(
        data.get("ciphertext"), "ciphertext", GCM_TAG_SIZE, MAX_ENCRYPTED_FILE_BYTES
    )

    aad = f"v{STORAGE_FORMAT_VERSION}:{STORAGE_ALGORITHM}".encode("ascii") + salt
    try:
        return decrypt_bytes(bytes(dek), nonce, ciphertext, associated_data=aad)
    except CryptoError as exc:
        raise EncryptedStorageError("Failed to decrypt or authenticate payload.") from exc
