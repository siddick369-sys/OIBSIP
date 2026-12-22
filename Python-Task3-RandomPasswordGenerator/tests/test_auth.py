"""Unit tests for master password authentication, rotation, and throttling."""

import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.security.encrypted_storage import load_encrypted_payload, save_encrypted_payload
from password_generator.security.key_derivation import ScryptParams
from password_generator.security.master_password import (
    AuthenticationError,
    BruteForceProtector,
    MasterPasswordValidationError,
    change_master_password,
    create_master_password,
    verify_master_password,
)

FAST_SCRYPT = ScryptParams(n=2**14, r=8, p=1, dklen=32)


class TestAuth(unittest.TestCase):
    """Tests for master password creation, verification, rotation, and throttling."""

    def test_first_setup_valid_and_unlock(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "security" / "auth_config.json"
            dek = create_master_password(
                cfg_path, "StrongMaster#2026", "StrongMaster#2026", params=FAST_SCRYPT
            )
            self.assertEqual(len(dek), 32)
            self.assertTrue(cfg_path.exists())
            raw_text = cfg_path.read_text(encoding="utf-8")
            self.assertNotIn("StrongMaster#2026", raw_text)

            unlocked_dek = verify_master_password(cfg_path, "StrongMaster#2026")
            self.assertEqual(unlocked_dek, dek)

    def test_setup_rejects_mismatch_short_and_whitespace(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "auth_config.json"
            with self.assertRaises(MasterPasswordValidationError):
                create_master_password(cfg_path, "ValidPass1234", "MismatchPass1234", params=FAST_SCRYPT)
            with self.assertRaises(MasterPasswordValidationError):
                create_master_password(cfg_path, "Short123", "Short123", params=FAST_SCRYPT)
            with self.assertRaises(MasterPasswordValidationError):
                create_master_password(cfg_path, "            ", "            ", params=FAST_SCRYPT)
            self.assertFalse(cfg_path.exists())

    def test_invalid_unlock_missing_or_corrupted_config(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "auth_config.json"
            with self.assertRaises(AuthenticationError):
                verify_master_password(cfg_path, "StrongMaster#2026")

            create_master_password(
                cfg_path, "StrongMaster#2026", "StrongMaster#2026", params=FAST_SCRYPT
            )
            with self.assertRaises(AuthenticationError):
                verify_master_password(cfg_path, "WrongMaster#2026")

            cfg_path.write_text("{corrupted json", encoding="utf-8")
            with self.assertRaises(AuthenticationError):
                verify_master_password(cfg_path, "StrongMaster#2026")

    def test_change_master_password_preserves_dek_and_encrypted_data(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "auth_config.json"
            vault_file = Path(tmp) / "vault.enc"
            dek = create_master_password(
                cfg_path, "OldMasterPass#2026", "OldMasterPass#2026", params=FAST_SCRYPT
            )
            save_encrypted_payload(vault_file, dek, b"sensitive-secret-data")

            new_dek = change_master_password(
                cfg_path,
                "OldMasterPass#2026",
                "NewMasterPass#2026",
                "NewMasterPass#2026",
                params=FAST_SCRYPT,
            )
            self.assertEqual(new_dek, dek)

            with self.assertRaises(AuthenticationError):
                verify_master_password(cfg_path, "OldMasterPass#2026")

            verified_dek = verify_master_password(cfg_path, "NewMasterPass#2026")
            self.assertEqual(verified_dek, dek)
            self.assertEqual(load_encrypted_payload(vault_file, verified_dek), b"sensitive-secret-data")

    def test_change_master_password_rolls_back_on_write_failure(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "auth_config.json"
            dek = create_master_password(
                cfg_path, "OldMasterPass#2026", "OldMasterPass#2026", params=FAST_SCRYPT
            )
            with patch(
                "password_generator.security.master_password.save_auth_config",
                side_effect=OSError("disk error"),
            ):
                with self.assertRaises(OSError):
                    change_master_password(
                        cfg_path,
                        "OldMasterPass#2026",
                        "NewMasterPass#2026",
                        "NewMasterPass#2026",
                        params=FAST_SCRYPT,
                    )
            # Old password still unlocks the original config
            self.assertEqual(verify_master_password(cfg_path, "OldMasterPass#2026"), dek)

    def test_bruteforce_progressive_backoff_and_reset(self) -> None:
        now = [100.0]
        protector = BruteForceProtector(clock=lambda: now[0], free_attempts=2, max_delay_seconds=15.0)
        self.assertEqual(protector.record_failure(), 0.0)
        self.assertEqual(protector.record_failure(), 0.0)
        self.assertEqual(protector.record_failure(), 1.0)
        self.assertGreater(protector.remaining_delay(), 0.0)
        now[0] += 1.5
        self.assertEqual(protector.remaining_delay(), 0.0)
        self.assertEqual(protector.record_failure(), 2.0)
        protector.record_success()
        self.assertEqual(protector.failures, 0)
        self.assertEqual(protector.remaining_delay(), 0.0)


if __name__ == "__main__":
    unittest.main()
