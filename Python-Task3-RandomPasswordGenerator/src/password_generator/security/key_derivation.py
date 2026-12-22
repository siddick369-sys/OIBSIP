"""Key derivation using hashlib.scrypt and HKDF-SHA256 for domain separation."""

from __future__ import annotations

from dataclasses import dataclass
import hashlib

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

MIN_SCRYPT_N = 2**14
MAX_SCRYPT_N = 2**20
MIN_SCRYPT_R = 1
MAX_SCRYPT_R = 32
MIN_SCRYPT_P = 1
MAX_SCRYPT_P = 16
MIN_DKLEN = 32
MAX_DKLEN = 64
MAX_SCRYPT_MEM_BYTES = 128 * 1024 * 1024

MIN_SALT_BYTES = 16
MAX_SALT_BYTES = 64

AUTH_HKDF_INFO = b"oibsip-pwgen-v1-auth"
KEK_HKDF_INFO = b"oibsip-pwgen-v1-kek"


class KeyDerivationError(ValueError):
    """Raised when KDF parameters or inputs are invalid."""


@dataclass(frozen=True)
class ScryptParams:
    """Versioned, validated scrypt work factors."""

    n: int = 2**15
    r: int = 8
    p: int = 1
    dklen: int = 32

    def validate(self) -> None:
        for name, val in (("n", self.n), ("r", self.r), ("p", self.p), ("dklen", self.dklen)):
            if isinstance(val, bool) or not isinstance(val, int):
                raise KeyDerivationError(f"scrypt parameter '{name}' must be an integer.")
        if self.n < MIN_SCRYPT_N or self.n > MAX_SCRYPT_N or (self.n & (self.n - 1)) != 0:
            raise KeyDerivationError("scrypt 'n' must be a power of 2 within allowed bounds.")
        if not (MIN_SCRYPT_R <= self.r <= MAX_SCRYPT_R):
            raise KeyDerivationError("scrypt 'r' is out of allowed bounds.")
        if not (MIN_SCRYPT_P <= self.p <= MAX_SCRYPT_P):
            raise KeyDerivationError("scrypt 'p' is out of allowed bounds.")
        if not (MIN_DKLEN <= self.dklen <= MAX_DKLEN):
            raise KeyDerivationError("scrypt 'dklen' is out of allowed bounds.")
        if 128 * self.n * self.r > MAX_SCRYPT_MEM_BYTES:
            raise KeyDerivationError("scrypt memory cost exceeds allowed limit.")

    def to_dict(self) -> dict[str, int]:
        self.validate()
        return {"n": self.n, "r": self.r, "p": self.p, "dklen": self.dklen}

    @classmethod
    def from_dict(cls, data: object) -> ScryptParams:
        if not isinstance(data, dict):
            raise KeyDerivationError("kdf_params must be a JSON object.")
        expected = {"n", "r", "p", "dklen"}
        if set(data.keys()) != expected:
            raise KeyDerivationError("kdf_params contains unexpected or missing fields.")
        params = cls(n=data["n"], r=data["r"], p=data["p"], dklen=data["dklen"])
        params.validate()
        return params


def derive_master_secret(master_password: str, salt: bytes, params: ScryptParams) -> bytes:
    """Derive base key material from master password using scrypt."""
    if not isinstance(master_password, str) or not master_password:
        raise KeyDerivationError("Master password must be a non-empty string.")
    if not isinstance(salt, (bytes, bytearray)) or not (MIN_SALT_BYTES <= len(salt) <= MAX_SALT_BYTES):
        raise KeyDerivationError("Salt length is out of allowed bounds.")
    params.validate()

    mem_needed = max(64 * 1024 * 1024, 128 * params.n * params.r + 1024 * 1024)
    return hashlib.scrypt(
        master_password.encode("utf-8"),
        salt=bytes(salt),
        n=params.n,
        r=params.r,
        p=params.p,
        maxmem=min(mem_needed, MAX_SCRYPT_MEM_BYTES + 1024 * 1024),
        dklen=params.dklen,
    )


def _hkdf_expand(master_secret: bytes, salt: bytes, info: bytes, length: int = 32) -> bytes:
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=length,
        salt=salt,
        info=info,
    )
    return hkdf.derive(master_secret)


def derive_auth_and_kek(
    master_password: str, salt: bytes, params: ScryptParams
) -> tuple[bytes, bytes]:
    """Derive separate 32-byte authentication key and 32-byte KEK via scrypt + HKDF."""
    master_secret = derive_master_secret(master_password, salt, params)
    auth_key = _hkdf_expand(master_secret, bytes(salt), AUTH_HKDF_INFO, length=32)
    kek = _hkdf_expand(master_secret, bytes(salt), KEK_HKDF_INFO, length=32)
    return auth_key, kek
