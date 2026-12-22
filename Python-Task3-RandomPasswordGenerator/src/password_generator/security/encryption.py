"""Authenticated encryption primitives using AES-256-GCM."""

from __future__ import annotations

import secrets

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

AES_KEY_SIZE = 32
GCM_NONCE_SIZE = 12
GCM_TAG_SIZE = 16


class CryptoError(ValueError):
    """Raised when encryption/decryption or authentication tag verification fails."""


def generate_dek() -> bytes:
    """Generate a cryptographically random 256-bit Data Encryption Key (DEK)."""
    return secrets.token_bytes(AES_KEY_SIZE)


def encrypt_bytes(
    key: bytes, plaintext: bytes, *, associated_data: bytes | None = None
) -> tuple[bytes, bytes]:
    """Encrypt plaintext with AES-256-GCM and a fresh random 96-bit nonce."""
    if not isinstance(key, (bytes, bytearray)) or len(key) != AES_KEY_SIZE:
        raise CryptoError("Encryption key must be 32 bytes for AES-256-GCM.")
    if not isinstance(plaintext, (bytes, bytearray)):
        raise CryptoError("Plaintext must be bytes.")

    nonce = secrets.token_bytes(GCM_NONCE_SIZE)
    ciphertext = AESGCM(bytes(key)).encrypt(nonce, bytes(plaintext), associated_data)
    return nonce, ciphertext


def decrypt_bytes(
    key: bytes,
    nonce: bytes,
    ciphertext: bytes,
    *,
    associated_data: bytes | None = None,
) -> bytes:
    """Decrypt and authenticate AES-256-GCM ciphertext."""
    if not isinstance(key, (bytes, bytearray)) or len(key) != AES_KEY_SIZE:
        raise CryptoError("Decryption key must be 32 bytes for AES-256-GCM.")
    if not isinstance(nonce, (bytes, bytearray)) or len(nonce) != GCM_NONCE_SIZE:
        raise CryptoError("Invalid AES-GCM nonce length.")
    if not isinstance(ciphertext, (bytes, bytearray)) or len(ciphertext) < GCM_TAG_SIZE:
        raise CryptoError("Invalid or truncated AES-GCM ciphertext.")

    try:
        return AESGCM(bytes(key)).decrypt(bytes(nonce), bytes(ciphertext), associated_data)
    except InvalidTag as exc:
        raise CryptoError("Authentication tag verification failed.") from exc
