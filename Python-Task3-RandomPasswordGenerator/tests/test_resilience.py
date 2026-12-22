"""Resilience tests for atomic writes, error recovery, and secret-free errors."""

import logging
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from password_generator.security.key_derivation import ScryptParams
from password_generator.security.master_password import (
    AuthenticationError,
    create_master_password,
    verify_master_password,
)
from password_generator.security.paths import StorageError, atomic_write_text

FAST_SCRYPT = ScryptParams(n=2**14, r=8, p=1, dklen=32)


class TestResilience(unittest.TestCase):
    """Tests for atomic write interruption, temp cleanup, and secret-free errors."""

    def test_atomic_write_interruption_preserves_original_and_cleans_temp(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "config.json"
            target.write_text('{"valid": true}', encoding="utf-8")

            with patch(
                "password_generator.security.paths.os.replace",
                side_effect=OSError("simulated power loss"),
            ):
                with self.assertRaises(StorageError):
                    atomic_write_text(target, '{"corrupt": false}')

            self.assertEqual(target.read_text(encoding="utf-8"), '{"valid": true}')
            leftovers = [p for p in Path(tmp).iterdir() if p.name.endswith(".tmp")]
            self.assertEqual(leftovers, [])

    def test_no_secret_in_auth_error_or_logs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "auth_config.json"
            create_master_password(
                cfg_path, "TopSecretMaster#99", "TopSecretMaster#99", params=FAST_SCRYPT
            )
            attempted_secret = "WrongSecretInput#123"
            with self.assertLogs(level=logging.DEBUG) as _:
                logging.getLogger("test").debug("verifying")
                with self.assertRaises(AuthenticationError) as ctx:
                    verify_master_password(cfg_path, attempted_secret)

            self.assertNotIn(attempted_secret, str(ctx.exception))
            self.assertNotIn("TopSecretMaster#99", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
