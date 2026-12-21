"""User profile management service."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from app.database import DatabaseManager, DuplicateUserError

MAX_USERNAME_LENGTH = 80


class UserValidationError(ValueError):
    """Raised when a user profile name is invalid."""


@dataclass(frozen=True)
class UserProfile:
    """Represents a persisted user profile."""

    id: int
    name: str
    normalized_name: str
    created_at: str


def normalize_username(raw_name: object) -> tuple[str, str]:
    """Validate and normalize a user profile name.

    Returns (display_name, normalized_name).
    """
    if not isinstance(raw_name, str):
        raise UserValidationError("User name must be text.")

    cleaned = " ".join(raw_name.strip().split())
    if not cleaned:
        raise UserValidationError("User name cannot be empty.")
    if len(cleaned) > MAX_USERNAME_LENGTH:
        raise UserValidationError(
            f"User name must not exceed {MAX_USERNAME_LENGTH} characters."
        )

    return cleaned, cleaned.casefold()


class UserService:
    """Service for creating, listing, and resolving user profiles."""

    def __init__(self, db: DatabaseManager) -> None:
        self.db = db

    def create_user(self, raw_name: str) -> UserProfile:
        """Create and persist a new user profile."""
        display_name, normalized = normalize_username(raw_name)
        created_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

        with self.db.connection(write=True) as conn:
            existing = conn.execute(
                "SELECT id FROM users WHERE normalized_name = ?",
                (normalized,),
            ).fetchone()
            if existing is not None:
                raise DuplicateUserError(
                    f"A profile named '{display_name}' already exists."
                )

            cursor = conn.execute(
                """
                INSERT INTO users (name, normalized_name, created_at)
                VALUES (?, ?, ?)
                """,
                (display_name, normalized, created_at),
            )
            user_id = int(cursor.lastrowid)

        return UserProfile(
            id=user_id,
            name=display_name,
            normalized_name=normalized,
            created_at=created_at,
        )

    def list_users(self) -> list[UserProfile]:
        """Return all user profiles ordered alphabetically by name."""
        with self.db.connection(write=False) as conn:
            rows = conn.execute(
                """
                SELECT id, name, normalized_name, created_at
                FROM users
                ORDER BY normalized_name ASC, id ASC
                """
            ).fetchall()

        return [
            UserProfile(
                id=int(row["id"]),
                name=str(row["name"]),
                normalized_name=str(row["normalized_name"]),
                created_at=str(row["created_at"]),
            )
            for row in rows
        ]

    def get_user_by_id(self, user_id: int) -> UserProfile | None:
        """Return a user profile by its primary key ID, or None if not found."""
        with self.db.connection(write=False) as conn:
            row = conn.execute(
                """
                SELECT id, name, normalized_name, created_at
                FROM users
                WHERE id = ?
                """,
                (user_id,),
            ).fetchone()

        if row is None:
            return None
        return UserProfile(
            id=int(row["id"]),
            name=str(row["name"]),
            normalized_name=str(row["normalized_name"]),
            created_at=str(row["created_at"]),
        )

    def get_user_by_name(self, raw_name: str) -> UserProfile | None:
        """Find a user profile by normalized name, or return None."""
        _, normalized = normalize_username(raw_name)
        with self.db.connection(write=False) as conn:
            row = conn.execute(
                """
                SELECT id, name, normalized_name, created_at
                FROM users
                WHERE normalized_name = ?
                """,
                (normalized,),
            ).fetchone()

        if row is None:
            return None
        return UserProfile(
            id=int(row["id"]),
            name=str(row["name"]),
            normalized_name=str(row["normalized_name"]),
            created_at=str(row["created_at"]),
        )
