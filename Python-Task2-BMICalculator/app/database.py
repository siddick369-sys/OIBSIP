"""SQLite database connection management, schema initialization, and error handling."""

from __future__ import annotations

import logging
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

logger = logging.getLogger(__name__)


class DatabaseError(Exception):
    """Base exception for all database-related failures."""


class DatabaseConnectionError(DatabaseError):
    """Raised when the SQLite database file cannot be opened or accessed."""


class DatabaseLockedError(DatabaseError):
    """Raised when the SQLite database is locked or busy."""


class DatabaseConstraintError(DatabaseError):
    """Raised when a SQLite integrity constraint fails."""


class DuplicateUserError(DatabaseConstraintError):
    """Raised when attempting to create a user profile that already exists."""


class ForeignKeyViolationError(DatabaseConstraintError):
    """Raised when referencing a non-existent user profile."""


class DatabaseReadError(DatabaseError):
    """Raised when reading from the database fails."""


class DatabaseWriteError(DatabaseError):
    """Raised when writing to the database fails."""


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bmi_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    weight_kg REAL NOT NULL,
    height_m REAL NOT NULL,
    bmi REAL NOT NULL,
    category TEXT NOT NULL,
    recorded_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_bmi_records_user_recorded_at
    ON bmi_records (user_id, recorded_at, id);
"""


class DatabaseManager:
    """Manages SQLite connections, foreign keys, transactions, and error mapping."""

    def __init__(self, db_path: str | Path, timeout: float = 5.0) -> None:
        self.db_path = Path(db_path)
        self.timeout = timeout

    @contextmanager
    def connection(self, *, write: bool = False) -> Iterator[sqlite3.Connection]:
        """Open a SQLite connection with foreign keys enabled and safe error handling."""
        try:
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            logger.error("Database directory creation failed: %s", type(exc).__name__)
            raise DatabaseConnectionError(
                "Unable to access the database directory."
            ) from exc

        conn: sqlite3.Connection | None = None
        try:
            conn = sqlite3.connect(self.db_path, timeout=self.timeout)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON;")
        except sqlite3.OperationalError as exc:
            if conn is not None:
                conn.close()
            raise self._map_operational_error(exc, is_connect=True) from exc
        except sqlite3.Error as exc:
            if conn is not None:
                conn.close()
            logger.error("SQLite connection error: %s", type(exc).__name__)
            raise DatabaseConnectionError(
                "Unable to open the local SQLite database."
            ) from exc

        try:
            yield conn
            if write:
                conn.commit()
        except DatabaseError:
            if write:
                conn.rollback()
            raise
        except sqlite3.IntegrityError as exc:
            if write:
                conn.rollback()
            raise self._map_integrity_error(exc) from exc
        except sqlite3.OperationalError as exc:
            if write:
                conn.rollback()
            raise self._map_operational_error(exc, is_connect=False) from exc
        except sqlite3.Error as exc:
            if write:
                conn.rollback()
            logger.error("SQLite query error: %s", type(exc).__name__)
            if write:
                raise DatabaseWriteError("Failed to write data to the database.") from exc
            raise DatabaseReadError("Failed to read data from the database.") from exc
        finally:
            conn.close()

    def initialize(self) -> None:
        """Create required tables and indexes if they do not already exist."""
        with self.connection(write=True) as conn:
            conn.executescript(SCHEMA_SQL)
            version = int(conn.execute("PRAGMA user_version;").fetchone()[0])
            if version == 0:
                conn.execute("PRAGMA user_version = 1;")

    @staticmethod
    def _map_operational_error(exc: sqlite3.OperationalError, *, is_connect: bool) -> DatabaseError:
        msg = str(exc).lower()
        logger.error("SQLite operational error (%s)", "connect" if is_connect else "query")
        if "locked" in msg or "busy" in msg:
            return DatabaseLockedError(
                "The database is currently busy or locked. Please try again."
            )
        if is_connect or "unable to open" in msg:
            return DatabaseConnectionError(
                "Unable to open the SQLite database file. Check file permissions."
            )
        return DatabaseReadError(
            "A database operational error occurred while accessing records."
        )

    @staticmethod
    def _map_integrity_error(exc: sqlite3.IntegrityError) -> DatabaseConstraintError:
        msg = str(exc).lower()
        logger.warning("SQLite integrity constraint triggered")
        if "unique" in msg or "users.normalized_name" in msg:
            return DuplicateUserError("A user profile with this name already exists.")
        if "foreign key" in msg:
            return ForeignKeyViolationError(
                "Cannot save measurement: the selected user profile does not exist."
            )
        return DatabaseConstraintError("Database integrity constraint failed.")
