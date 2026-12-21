"""Portable SQLite backup, integrity validation, and atomic restore service."""

from __future__ import annotations

import hashlib
import os
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from app.database import DatabaseError, DatabaseManager

CURRENT_SCHEMA_VERSION = 1
SQLITE_HEADER_MAGIC = b"SQLite format 3\x00"
REQUIRED_TABLES: dict[str, set[str]] = {
    "users": {"id", "name", "normalized_name", "created_at"},
    "bmi_records": {"id", "user_id", "weight_kg", "height_m", "bmi", "category", "recorded_at"},
}


class BackupError(Exception):
    """Base exception for backup and restore failures."""


class BackupValidationError(BackupError):
    """Raised when a backup file is missing, unreadable, corrupt, or incomplete."""


class IncompatibleBackupVersionError(BackupValidationError):
    """Raised when a backup comes from an unsupported future schema version."""


class EmptyDatabaseBackupError(BackupError):
    """Raised when attempting to back up a database with no profiles or records."""


class RestoreAbortedError(BackupError):
    """Raised when restore is cancelled or lacks explicit user confirmation."""


@dataclass(frozen=True)
class BackupMetadata:
    """Validated metadata inspected from a portable SQLite backup file."""

    file_path: Path
    schema_version: int
    profile_count: int
    record_count: int
    backup_timestamp: str | None
    sha256: str
    file_size_bytes: int


@dataclass(frozen=True)
class BackupResult:
    """Result of creating and validating a portable SQLite backup."""

    backup_path: Path
    profile_count: int
    record_count: int
    sha256: str


@dataclass(frozen=True)
class RestoreResult:
    """Result of an atomic, safety-backed database restore."""

    restored_from: Path
    safety_backup_path: Path | None
    profile_count: int
    record_count: int


def default_backup_filename(now: datetime | None = None) -> str:
    """Return the standard portable backup filename."""
    ts = (now or datetime.now(timezone.utc)).strftime("%Y-%m-%d_%H-%M-%S")
    return f"BMI_Calculator_Backup_{ts}.sqlite"


def compute_file_sha256(file_path: str | Path) -> str:
    """Compute SHA-256 hex digest for a file without loading it all into memory."""
    digest = hashlib.sha256()
    with Path(file_path).open("rb") as handle:
        while chunk := handle.read(65536):
            digest.update(chunk)
    return digest.hexdigest().upper()


def _check_sqlite_file_header(path: Path) -> None:
    if not path.exists():
        raise BackupValidationError(f"Backup file does not exist: '{path}'.")
    if not path.is_file():
        raise BackupValidationError(f"Selected path is not a file: '{path}'.")
    try:
        with path.open("rb") as handle:
            header = handle.read(len(SQLITE_HEADER_MAGIC))
    except OSError as exc:
        raise BackupValidationError(f"Cannot read backup file '{path}': {exc}") from exc

    if header != SQLITE_HEADER_MAGIC:
        raise BackupValidationError(
            "Selected file is not a valid SQLite database."
        )


def validate_backup(backup_path: str | Path) -> BackupMetadata:
    """Validate SQLite integrity, foreign keys, schema version, and table structure."""
    path = Path(backup_path)
    _check_sqlite_file_header(path)

    conn: sqlite3.Connection | None = None
    try:
        conn = sqlite3.connect(path, timeout=5.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")

        integrity_rows = conn.execute("PRAGMA integrity_check;").fetchall()
        if [str(r[0]).lower() for r in integrity_rows] != ["ok"]:
            raise BackupValidationError("SQLite integrity check failed: database is corrupted.")

        fk_rows = conn.execute("PRAGMA foreign_key_check;").fetchall()
        if fk_rows:
            raise BackupValidationError(
                "Foreign key integrity check failed: orphaned BMI records detected."
            )

        schema_version = int(conn.execute("PRAGMA user_version;").fetchone()[0])
        if schema_version > CURRENT_SCHEMA_VERSION:
            raise IncompatibleBackupVersionError(
                f"Backup schema version {schema_version} is newer than supported version {CURRENT_SCHEMA_VERSION}."
            )

        existing_tables = {
            str(row[0])
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        }
        for table_name, expected_cols in REQUIRED_TABLES.items():
            if table_name not in existing_tables:
                raise BackupValidationError(
                    f"Backup is incomplete: missing required table '{table_name}'."
                )
            cols = {
                str(col["name"])
                for col in conn.execute(f"PRAGMA table_info({table_name});").fetchall()
            }
            missing_cols = expected_cols - cols
            if missing_cols:
                raise BackupValidationError(
                    f"Backup table '{table_name}' is missing columns: {', '.join(sorted(missing_cols))}."
                )

        profile_count = int(conn.execute("SELECT COUNT(*) FROM users;").fetchone()[0])
        record_count = int(conn.execute("SELECT COUNT(*) FROM bmi_records;").fetchone()[0])
        latest_row = conn.execute("SELECT MAX(recorded_at) FROM bmi_records;").fetchone()
        latest_ts = str(latest_row[0]) if latest_row and latest_row[0] else None
    except BackupValidationError:
        raise
    except sqlite3.DatabaseError as exc:
        raise BackupValidationError(f"Invalid or corrupted SQLite database: {exc}") from exc
    except OSError as exc:
        raise BackupValidationError(f"Unable to access backup file '{path}': {exc}") from exc
    finally:
        if conn is not None:
            conn.close()

    if latest_ts is None:
        mtime = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc)
        latest_ts = mtime.isoformat(timespec="seconds")

    return BackupMetadata(
        file_path=path,
        schema_version=schema_version,
        profile_count=profile_count,
        record_count=record_count,
        backup_timestamp=latest_ts,
        sha256=compute_file_sha256(path),
        file_size_bytes=path.stat().st_size,
    )


def inspect_backup(backup_path: str | Path) -> BackupMetadata:
    """Read-only inspection and validation of a backup file before restore."""
    return validate_backup(backup_path)


def _sqlite_online_backup(source_conn: sqlite3.Connection, dest_path: Path) -> None:
    """Copy a SQLite database safely using Connection.backup()."""
    dest_conn: sqlite3.Connection | None = None
    try:
        dest_conn = sqlite3.connect(dest_path, timeout=5.0)
        source_conn.backup(dest_conn)
        dest_conn.commit()
    except sqlite3.Error as exc:
        raise BackupError(f"SQLite backup operation failed: {exc}") from exc
    finally:
        if dest_conn is not None:
            dest_conn.close()


def create_backup(
    db_manager: DatabaseManager,
    destination_path: str | Path,
    *,
    allow_empty: bool = False,
    overwrite: bool = False,
) -> BackupResult:
    """Create a validated, portable SQLite backup without modifying the source database."""
    source_path = db_manager.db_path.resolve()
    dest_path = Path(destination_path).resolve()

    if source_path == dest_path:
        raise BackupError("Backup destination cannot be the active database file.")
    if dest_path.exists() and not overwrite:
        raise BackupError(
            f"Destination file already exists and will not be overwritten silently: '{dest_path}'."
        )

    try:
        dest_path.parent.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        raise BackupError(f"Cannot create backup directory: {exc}") from exc

    staging_path = dest_path.parent / f".backup_staging_{uuid4().hex}.sqlite"
    try:
        with db_manager.connection(write=False) as source_conn:
            profile_count = int(source_conn.execute("SELECT COUNT(*) FROM users;").fetchone()[0])
            record_count = int(source_conn.execute("SELECT COUNT(*) FROM bmi_records;").fetchone()[0])
            if not allow_empty and profile_count == 0 and record_count == 0:
                raise EmptyDatabaseBackupError(
                    "No profiles or BMI measurements exist to back up."
                )
            _sqlite_online_backup(source_conn, staging_path)
        meta = validate_backup(staging_path)
        os.replace(staging_path, dest_path)
    except (BackupError, DatabaseError):
        staging_path.unlink(missing_ok=True)
        raise
    except OSError as exc:
        staging_path.unlink(missing_ok=True)
        raise BackupError(f"Failed to write backup file '{dest_path}': {exc}") from exc

    return BackupResult(
        backup_path=dest_path,
        profile_count=meta.profile_count,
        record_count=meta.record_count,
        sha256=meta.sha256,
    )


def restore_backup(
    db_manager: DatabaseManager,
    backup_path: str | Path,
    *,
    confirmed: bool = False,
    safety_backup_dir: Path | None = None,
) -> RestoreResult:
    """Validate and atomically restore a portable SQLite backup with safety rollback."""
    if not confirmed:
        raise RestoreAbortedError("Restore aborted: explicit user confirmation is required.")

    src_backup = Path(backup_path).resolve()
    active_db = db_manager.db_path.resolve()
    if src_backup == active_db:
        raise BackupError("Cannot restore from the currently active database file.")

    # 1. Fully validate candidate backup before touching active DB
    meta = validate_backup(src_backup)

    # 2. Create and validate safety backup of current active DB if it exists
    safety_path: Path | None = None
    if active_db.exists():
        safety_dir = safety_backup_dir or (active_db.parent / "safety_backups")
        safety_dir.mkdir(parents=True, exist_ok=True)
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%d_%H-%M-%S")
        safety_path = safety_dir / f"PreRestore_Safety_{ts}_{uuid4().hex[:6]}.sqlite"
        try:
            with db_manager.connection(write=False) as active_conn:
                _sqlite_online_backup(active_conn, safety_path)
            validate_backup(safety_path)
        except Exception:
            safety_path.unlink(missing_ok=True)
            raise

    # 3. Stage candidate backup on same filesystem as active_db
    active_db.parent.mkdir(parents=True, exist_ok=True)
    staging_path = active_db.parent / f".restore_staging_{uuid4().hex}.sqlite"

    try:
        backup_conn: sqlite3.Connection | None = None
        try:
            backup_conn = sqlite3.connect(src_backup, timeout=5.0)
            _sqlite_online_backup(backup_conn, staging_path)
        finally:
            if backup_conn is not None:
                backup_conn.close()

        # 4. Validate staged database completely before atomic swap
        validate_backup(staging_path)

        # 5. Remove stale WAL/SHM sidecars if any, then atomically replace active_db
        for suffix in ("-wal", "-shm"):
            sidecar = Path(f"{active_db}{suffix}")
            if sidecar.exists():
                sidecar.unlink(missing_ok=True)

        os.replace(staging_path, active_db)

        # 6. Verify restored active_db opens cleanly and passes validation
        validate_backup(active_db)
    except Exception as exc:
        staging_path.unlink(missing_ok=True)
        rollback_error: Exception | None = None
        if safety_path is not None and safety_path.exists():
            rollback_staging = active_db.parent / f".rollback_{uuid4().hex}.sqlite"
            try:
                safety_conn = sqlite3.connect(safety_path, timeout=5.0)
                try:
                    _sqlite_online_backup(safety_conn, rollback_staging)
                    os.replace(rollback_staging, active_db)
                finally:
                    safety_conn.close()
            except Exception as rb_exc:
                rollback_staging.unlink(missing_ok=True)
                rollback_error = rb_exc

        if rollback_error is not None:
            raise BackupError(
                f"Restore failed ({exc}) and automatic rollback also failed ({rollback_error}). "
                f"Safety backup is preserved at: '{safety_path}'."
            ) from exc
        if isinstance(exc, BackupError):
            raise
        raise BackupError(f"Restore failed safely; original database preserved: {exc}") from exc

    return RestoreResult(
        restored_from=src_backup,
        safety_backup_path=safety_path,
        profile_count=meta.profile_count,
        record_count=meta.record_count,
    )
