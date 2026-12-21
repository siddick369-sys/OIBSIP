"""BMI measurement history persistence and query service."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from app.bmi_calculator import BMIResult
from app.database import DatabaseManager, ForeignKeyViolationError


@dataclass(frozen=True)
class BMIRecord:
    """Represents a persisted BMI measurement belonging to a user."""

    id: int
    user_id: int
    weight_kg: float
    height_m: float
    bmi: float
    category: str
    recorded_at: str


class HistoryService:
    """Manages saving and retrieving BMI records isolated per user."""

    def __init__(self, db: DatabaseManager) -> None:
        self.db = db

    def record_measurement(
        self,
        user_id: int,
        result: BMIResult,
        recorded_at: str | None = None,
    ) -> BMIRecord:
        """Persist a validated BMIResult for the given user_id."""
        timestamp = recorded_at or datetime.now(timezone.utc).isoformat(timespec="seconds")

        with self.db.connection(write=True) as conn:
            user_exists = conn.execute(
                "SELECT 1 FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
            if user_exists is None:
                raise ForeignKeyViolationError(
                    "Cannot save measurement: the selected user profile does not exist."
                )

            cursor = conn.execute(
                """
                INSERT INTO bmi_records (
                    user_id, weight_kg, height_m, bmi, category, recorded_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    result.weight_kg,
                    result.height_m,
                    result.bmi,
                    result.category,
                    timestamp,
                ),
            )
            record_id = int(cursor.lastrowid)

        return BMIRecord(
            id=record_id,
            user_id=user_id,
            weight_kg=result.weight_kg,
            height_m=result.height_m,
            bmi=result.bmi,
            category=result.category,
            recorded_at=timestamp,
        )

    def get_user_history(self, user_id: int, *, descending: bool = True) -> list[BMIRecord]:
        """Return BMI records for a specific user ordered by timestamp."""
        order = "DESC" if descending else "ASC"
        query = f"""
            SELECT id, user_id, weight_kg, height_m, bmi, category, recorded_at
            FROM bmi_records
            WHERE user_id = ?
            ORDER BY recorded_at {order}, id {order}
        """
        with self.db.connection(write=False) as conn:
            rows = conn.execute(query, (user_id,)).fetchall()

        return [
            BMIRecord(
                id=int(row["id"]),
                user_id=int(row["user_id"]),
                weight_kg=float(row["weight_kg"]),
                height_m=float(row["height_m"]),
                bmi=float(row["bmi"]),
                category=str(row["category"]),
                recorded_at=str(row["recorded_at"]),
            )
            for row in rows
        ]

    def get_chart_series(self, user_id: int) -> list[BMIRecord]:
        """Return chronological BMI records (oldest first) for chart plotting."""
        return self.get_user_history(user_id, descending=False)
