"""Security and cryptographic foundation package for Password Generator 2.0."""

from .auth_config import AuthConfig, ConfigFormatError, load_auth_config, save_auth_config
from .encrypted_storage import EncryptedStorageError, load_encrypted_payload, save_encrypted_payload
from .encryption import CryptoError, decrypt_bytes, encrypt_bytes, generate_dek
from .key_derivation import KeyDerivationError, ScryptParams, derive_auth_and_kek
from .master_password import (
    MIN_MASTER_PASSWORD_LENGTH,
    AuthenticationError,
    BruteForceProtector,
    MasterPasswordValidationError,
    change_master_password,
    create_master_password,
    validate_new_master_password,
    verify_master_password,
)
from .paths import (
    StorageError,
    get_auth_config_path,
    get_preferences_path,
    get_user_data_dir,
    get_vault_dir,
)
from .session import SessionError, SessionManager, SessionState

__all__ = [
    "AuthConfig",
    "AuthenticationError",
    "BruteForceProtector",
    "ConfigFormatError",
    "CryptoError",
    "EncryptedStorageError",
    "KeyDerivationError",
    "MIN_MASTER_PASSWORD_LENGTH",
    "MasterPasswordValidationError",
    "ScryptParams",
    "SessionError",
    "SessionManager",
    "SessionState",
    "StorageError",
    "change_master_password",
    "create_master_password",
    "decrypt_bytes",
    "derive_auth_and_kek",
    "encrypt_bytes",
    "generate_dek",
    "get_auth_config_path",
    "get_preferences_path",
    "get_user_data_dir",
    "get_vault_dir",
    "load_auth_config",
    "load_encrypted_payload",
    "save_auth_config",
    "save_encrypted_payload",
    "validate_new_master_password",
    "verify_master_password",
]
