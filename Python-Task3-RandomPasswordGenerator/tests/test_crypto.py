"""Unit tests for key derivation, AES-256-GCM encryption, and encrypted storage."""

import base64
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.security.auth_config import AuthConfig, ConfigFormatError
from password_generator.security.encrypted_storage import (
    EncryptedStorageError,
    load_encrypted_payload,
    save_encrypted_payload,
)
from password_generator.security.encryption import CryptoError, decrypt_bytes, encrypt_bytes, generate_dek
from password_generator.security.key_derivation import KeyDerivationError, ScryptParams, derive_auth_and_kek

FAST_SCRYPT = ScryptParams(n=2**14, r=8, p=1, dklen=32)


class TestCrypto(unittest.TestCase):
    """Tests for cryptographic separation, AES-GCM authenticity, and format validation."""

    def test_hkdf_produces_distinct_auth_and_kek_keys(self) -> None:
        salt = b"0123456789abcdef"
        auth_key, kek = derive_auth_and_kek("MasterPassword123", salt, FAST_SCRYPT)
        self.assertEqual(len(auth_key), 32)
        self.assertEqual(len(kek), 32)
        self.assertNotEqual(auth_key, kek)

    def test_encrypt_decrypt_roundtrip_and_no_plaintext_on_disk(self) -> None:
        dek = generate_dek()
        secret_payload = b"ultra-sensitive-token-xyz-987654"
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "vault.enc"
            save_encrypted_payload(path, dek, secret_payload)
            raw_file = path.read_text(encoding="utf-8")
            self.assertNotIn("ultra-sensitive-token-xyz-987654", raw_file)
            decrypted = load_encrypted_payload(path, dek)
            self.assertEqual(decrypted, secret_payload)

    def test_wrong_key_and_tampered_ciphertext_or_nonce_fail(self) -> None:
        dek = generate_dek()
        wrong_dek = generate_dek()
        nonce, ct = encrypt_bytes(dek, b"confidential")

        with self.assertRaises(CryptoError):
            decrypt_bytes(wrong_dek, nonce, ct)

        tampered_ct = bytearray(ct)
        tampered_ct[0] ^= 0xFF
        with self.assertRaises(CryptoError):
            decrypt_bytes(dek, nonce, bytes(tampered_ct))

        tampered_nonce = bytearray(nonce)
        tampered_nonce[0] ^= 0xFF
        with self.assertRaises(CryptoError):
            decrypt_bytes(dek, bytes(tampered_nonce), ct)

        with self.assertRaises(CryptoError):
            decrypt_bytes(dek, nonce, ct[:8])

    def test_storage_rejects_unknown_version_algorithm_and_truncated_data(self) -> None:
        dek = generate_dek()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "vault.enc"
            save_encrypted_payload(path, dek, b"hello")
            data = json.loads(path.read_text(encoding="utf-8"))

            bad_ver = dict(data, version=99)
            path.write_text(json.dumps(bad_ver), encoding="utf-8")
            with self.assertRaises(EncryptedStorageError):
                load_encrypted_payload(path, dek)

            bad_alg = dict(data, algorithm="RC4")
            path.write_text(json.dumps(bad_alg), encoding="utf-8")
            with self.assertRaises(EncryptedStorageError):
                load_encrypted_payload(path, dek)

            bad_ct = dict(data, ciphertext=base64.b64encode(b"short").decode("ascii"))
            path.write_text(json.dumps(bad_ct), encoding="utf-8")
            with self.assertRaises(EncryptedStorageError):
                load_encrypted_payload(path, dek)

    def test_invalid_scrypt_params_rejected(self) -> None:
        with self.assertRaises(KeyDerivationError):
            ScryptParams(n=12345).validate()  # not power of 2
        with self.assertRaises(KeyDerivationError):
            ScryptParams(n=2**10).validate()  # below minimum
        with self.assertRaises(ConfigFormatError):
            AuthConfig.from_dict({"version": 99})


if __name__ == "__main__":
    unittest.main()
