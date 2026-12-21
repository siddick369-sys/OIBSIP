"""Profile-level BMI analytics and deterministic time-window trend calculations."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from app.history_service import BMIRecord


@dataclass(frozen=True)
class TrendWindowResult:
    """Comparison of the latest BMI in [ref - N days, ref] vs (ref - 2N days, ref - N days]."""

    window_days: int
    current_bmi: float | None
    previous_bmi: float | None
    delta_bmi: float | None
    percent_change: float | None
    has_sufficient_data: bool
    status_text: str


@dataclass(frozen=True)
class ProfileAnalytics:
    """Aggregated BMI statistics and trends for a single user profile."""

    measurement_count: int
    latest_bmi: float | None
    latest_category: str | None
    average_bmi: float | None
    min_bmi: float | None
    max_bmi: float | None
    trend_7d: TrendWindowResult
    trend_30d: TrendWindowResult
    chronological_records: list[BMIRecord]


def _parse_utc_timestamp(iso_timestamp: str) -> datetime:
    """Parse an ISO-8601 timestamp into a timezone-aware UTC datetime."""
    dt = datetime.fromisoformat(iso_timestamp)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_window_trend(
    timed_records: list[tuple[datetime, BMIRecord]],
    window_days: int,
    reference_time: datetime,
) -> TrendWindowResult:
    """Compare latest BMI in (ref - N days, ref] against (ref - 2N days, ref - N days]."""
    ref_utc = reference_time.astimezone(timezone.utc)
    current_start = ref_utc - timedelta(days=window_days)
    previous_start = ref_utc - timedelta(days=window_days * 2)

    current_window = [
        rec for dt, rec in timed_records if current_start < dt <= ref_utc
    ]
    previous_window = [
        rec for dt, rec in timed_records if previous_start < dt <= current_start
    ]

    if not current_window or not previous_window:
        return TrendWindowResult(
            window_days=window_days,
            current_bmi=current_window[-1].bmi if current_window else None,
            previous_bmi=previous_window[-1].bmi if previous_window else None,
            delta_bmi=None,
            percent_change=None,
            has_sufficient_data=False,
            status_text="Insufficient data",
        )

    current_bmi = current_window[-1].bmi
    previous_bmi = previous_window[-1].bmi
    delta_bmi = round(current_bmi - previous_bmi, 2)

    if previous_bmi > 0:
        percent_change = round(((current_bmi - previous_bmi) / previous_bmi) * 100.0, 1)
        status_text = f"{delta_bmi:+.2f} ({percent_change:+.1f}%)"
    else:
        percent_change = None
        status_text = f"{delta_bmi:+.2f}"

    return TrendWindowResult(
        window_days=window_days,
        current_bmi=current_bmi,
        previous_bmi=previous_bmi,
        delta_bmi=delta_bmi,
        percent_change=percent_change,
        has_sufficient_data=True,
        status_text=status_text,
    )


def compute_profile_analytics(
    records: list[BMIRecord],
    reference_time: datetime | None = None,
) -> ProfileAnalytics:
    """Compute deterministic analytics for a single user's BMI records."""
    if not records:
        empty_7d = TrendWindowResult(7, None, None, None, None, False, "Insufficient data")
        empty_30d = TrendWindowResult(30, None, None, None, None, False, "Insufficient data")
        return ProfileAnalytics(
            measurement_count=0,
            latest_bmi=None,
            latest_category=None,
            average_bmi=None,
            min_bmi=None,
            max_bmi=None,
            trend_7d=empty_7d,
            trend_30d=empty_30d,
            chronological_records=[],
        )

    ref_utc = (
        reference_time.astimezone(timezone.utc)
        if reference_time is not None
        else datetime.now(timezone.utc)
    )

    timed = sorted(
        ((_parse_utc_timestamp(rec.recorded_at), rec) for rec in records),
        key=lambda item: (item[0], item[1].id),
    )
    chronological = [rec for _, rec in timed]
    bmi_values = [rec.bmi for rec in chronological]

    latest = chronological[-1]
    average_bmi = round(sum(bmi_values) / len(bmi_values), 2)

    return ProfileAnalytics(
        measurement_count=len(chronological),
        latest_bmi=latest.bmi,
        latest_category=latest.category,
        average_bmi=average_bmi,
        min_bmi=min(bmi_values),
        max_bmi=max(bmi_values),
        trend_7d=compute_window_trend(timed, 7, ref_utc),
        trend_30d=compute_window_trend(timed, 30, ref_utc),
        chronological_records=chronological,
    )
