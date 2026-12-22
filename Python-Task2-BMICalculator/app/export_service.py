"""CSV and multi-page PDF report export service isolated from Tkinter."""

from __future__ import annotations

import csv
from datetime import datetime, timezone
from math import ceil
from pathlib import Path

from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.figure import Figure
from matplotlib.patches import FancyBboxPatch, Rectangle

from app.analytics_service import ProfileAnalytics, compute_profile_analytics
from app.history_service import BMIRecord
from app.i18n import TranslationManager
from app.units import (
    HEIGHT_UNITS,
    WEIGHT_UNITS,
    format_height,
    format_weight,
)
from app.user_service import UserProfile

MEDICAL_DISCLAIMER_TEXT = (
    "Le BMI est un indicateur général de dépistage basé sur le poids et la taille. "
    "Il ne constitue pas un diagnostic médical. Son interprétation dépend notamment de "
    "l'âge et du contexte individuel. Ce rapport est fourni à titre informatif uniquement."
)

ROWS_PER_PDF_PAGE = 26


class ExportError(Exception):
    """Base exception for CSV/PDF export failures."""


class EmptyHistoryExportError(ExportError):
    """Raised when attempting to export an empty measurement history."""


def _validate_export_inputs(
    user: UserProfile,
    records: list[BMIRecord],
    weight_unit: str,
    height_unit: str,
) -> None:
    if weight_unit not in WEIGHT_UNITS:
        raise ExportError(f"Unsupported weight unit: {weight_unit}")
    if height_unit not in HEIGHT_UNITS:
        raise ExportError(f"Unsupported height unit: {height_unit}")
    if not records:
        raise EmptyHistoryExportError(
            f"No BMI measurements are recorded for '{user.name}'."
        )
    if any(rec.user_id != user.id for rec in records):
        raise ExportError(
            "Profile isolation error: cannot export records belonging to another user."
        )


def _format_ts(iso_timestamp: str) -> str:
    try:
        dt = datetime.fromisoformat(iso_timestamp)
        return dt.strftime("%Y-%m-%d %H:%M:%S")
    except ValueError:
        return iso_timestamp


def _format_short_ts(iso_timestamp: str) -> str:
    try:
        dt = datetime.fromisoformat(iso_timestamp)
        return dt.strftime("%Y-%m-%d\n%H:%M")
    except ValueError:
        return iso_timestamp[:16]


def export_profile_csv(
    user: UserProfile,
    records: list[BMIRecord],
    output_path: str | Path,
    weight_unit: str = "kg",
    height_unit: str = "m",
    i18n: TranslationManager | None = None,
) -> Path:
    """Export a single profile's BMI history to a UTF-8 BOM CSV file."""
    _validate_export_inputs(user, records, weight_unit, height_unit)
    analytics = compute_profile_analytics(records)
    target = Path(output_path)

    if i18n is not None:
        headers = i18n.t("csv_headers", w_unit=weight_unit, h_unit=height_unit).split(",")
    else:
        headers = [
            "Record ID",
            "Recorded At (UTC)",
            f"Weight ({weight_unit})",
            f"Height ({height_unit})",
            "BMI",
            "Category",
            "Weight Unit",
            "Height Unit",
        ]

    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(headers)
            for rec in analytics.chronological_records:
                cat_label = i18n.translate_category(rec.category) if i18n else rec.category
                writer.writerow(
                    [
                        rec.id,
                        _format_ts(rec.recorded_at),
                        format_weight(rec.weight_kg, weight_unit),
                        format_height(rec.height_m, height_unit),
                        f"{rec.bmi:.2f}",
                        cat_label,
                        weight_unit,
                        height_unit,
                    ]
                )
    except OSError as exc:
        raise ExportError(f"Unable to write CSV file '{target}': {exc}") from exc

    return target


def _draw_summary_page(
    user: UserProfile,
    analytics: ProfileAnalytics,
    generated_at: datetime,
    total_pages: int,
    i18n: TranslationManager | None = None,
) -> Figure:
    """Create Page 1 of the PDF report: header, KPI summary, embedded chart, disclaimer."""
    fig = Figure(figsize=(8.27, 11.69), dpi=150)
    fig.patch.set_facecolor("#FFFFFF")

    # Full-page coordinate canvas for clean typography & layout
    canvas_ax = fig.add_axes([0.0, 0.0, 1.0, 1.0])
    canvas_ax.set_axis_off()
    canvas_ax.set_xlim(0, 1)
    canvas_ax.set_ylim(0, 1)

    # Header banner
    canvas_ax.add_patch(
        Rectangle((0.06, 0.875), 0.88, 0.075, facecolor="#0F172A", edgecolor="none")
    )
    canvas_ax.text(
        0.085,
        0.923,
        i18n.t("pdf_title") if i18n else "BMI Health Report",
        color="#FFFFFF",
        fontsize=18,
        fontweight="bold",
        va="center",
    )
    canvas_ax.text(
        0.085,
        0.892,
        i18n.t("pdf_profile", name=user.name) if i18n else f"Profile: {user.name}",
        color="#CBD5E1",
        fontsize=10.5,
        va="center",
    )
    period_start = _format_ts(analytics.chronological_records[0].recorded_at)[:10]
    period_end = _format_ts(analytics.chronological_records[-1].recorded_at)[:10]
    ts_str = generated_at.strftime("%Y-%m-%d %H:%M")
    canvas_ax.text(
        0.915,
        0.920,
        i18n.t("pdf_generated", ts=ts_str) if i18n else f"Generated: {ts_str} UTC",
        color="#E2E8F0",
        fontsize=9,
        ha="right",
        va="center",
    )
    canvas_ax.text(
        0.915,
        0.892,
        i18n.t("pdf_period", start=period_start, end=period_end) if i18n else f"Period: {period_start} to {period_end}",
        color="#CBD5E1",
        fontsize=9,
        ha="right",
        va="center",
    )

    # Statistical Summary section
    canvas_ax.text(
        0.06,
        0.842,
        i18n.t("pdf_summary") if i18n else "Statistical Summary",
        color="#0F172A",
        fontsize=12.5,
        fontweight="bold",
    )

    cat_text = (
        i18n.translate_category(str(analytics.latest_category))
        if i18n
        else str(analytics.latest_category)
    )
    t7_text = (
        analytics.trend_7d.status_text
        if analytics.trend_7d.has_sufficient_data
        else (i18n.t("insufficient_data") if i18n else "Insufficient data")
    )
    t30_text = (
        analytics.trend_30d.status_text
        if analytics.trend_30d.has_sufficient_data
        else (i18n.t("insufficient_data") if i18n else "Insufficient data")
    )

    kpi_items = [
        (i18n.t("kpi_measurements") if i18n else "Measurements", str(analytics.measurement_count)),
        (i18n.t("kpi_current_bmi") if i18n else "Current BMI", f"{analytics.latest_bmi:.2f}"),
        (i18n.t("col_category") if i18n else "Current Category", cat_text),
        (i18n.t("kpi_average_bmi") if i18n else "Average BMI", f"{analytics.average_bmi:.2f}"),
        (i18n.t("pdf_min_bmi") if i18n else "Minimum BMI", f"{analytics.min_bmi:.2f}"),
        (i18n.t("pdf_max_bmi") if i18n else "Maximum BMI", f"{analytics.max_bmi:.2f}"),
        (i18n.t("kpi_trend_7d") if i18n else "7-Day Trend", t7_text),
        (i18n.t("kpi_trend_30d") if i18n else "30-Day Trend", t30_text),
    ]

    box_w = 0.205
    box_h = 0.068
    gap_x = 0.02
    for idx, (label, val) in enumerate(kpi_items):
        row = idx // 4
        col = idx % 4
        x0 = 0.06 + col * (box_w + gap_x)
        y0 = 0.755 - row * (box_h + 0.015)
        canvas_ax.add_patch(
            FancyBboxPatch(
                (x0, y0),
                box_w,
                box_h,
                boxstyle="round,pad=0.004,rounding_size=0.008",
                facecolor="#F8FAFC",
                edgecolor="#CBD5E1",
                linewidth=0.8,
            )
        )
        canvas_ax.text(
            x0 + 0.012,
            y0 + box_h - 0.020,
            label,
            color="#64748B",
            fontsize=8.2,
            fontweight="bold",
            va="center",
        )
        canvas_ax.text(
            x0 + 0.012,
            y0 + 0.022,
            val,
            color="#0F172A",
            fontsize=10.5,
            fontweight="bold",
            va="center",
        )

    # Embedded BMI Evolution Chart
    canvas_ax.text(
        0.06,
        0.630,
        i18n.t("chart_title_user", name=user.name) if i18n else f"BMI Evolution — {user.name}",
        color="#0F172A",
        fontsize=12.5,
        fontweight="bold",
    )

    chart_ax = fig.add_axes([0.11, 0.26, 0.81, 0.34])
    chart_ax.set_facecolor("#F8FAFC")
    records = analytics.chronological_records
    x_pos = list(range(len(records)))
    bmis = [r.bmi for r in records]
    x_labels = [_format_short_ts(r.recorded_at) for r in records]

    chart_ax.axhline(
        18.5,
        color="#3B82F6",
        linestyle="--",
        linewidth=1.0,
        alpha=0.85,
        label=i18n.t("chart_leg_under") if i18n else "Underweight (<18.5)",
    )
    chart_ax.axhline(
        25.0,
        color="#16A34A",
        linestyle="--",
        linewidth=1.0,
        alpha=0.85,
        label=i18n.t("chart_leg_over") if i18n else "Overweight (25.0)",
    )
    chart_ax.axhline(
        30.0,
        color="#DC2626",
        linestyle="--",
        linewidth=1.0,
        alpha=0.85,
        label=i18n.t("chart_leg_obese") if i18n else "Obese (30.0)",
    )
    chart_ax.plot(
        x_pos,
        bmis,
        color="#0F172A",
        linewidth=2.0,
        marker="o",
        markersize=5.5,
        markerfacecolor="#2563EB",
        markeredgecolor="#FFFFFF",
        markeredgewidth=1.0,
        label=i18n.t("chart_leg_recorded") if i18n else "Recorded BMI",
        zorder=4,
    )
    if len(records) <= 12:
        for i, val in enumerate(bmis):
            chart_ax.annotate(
                f"{val:.2f}",
                (i, val),
                textcoords="offset points",
                xytext=(0, 7),
                ha="center",
                fontsize=7.5,
                fontweight="bold",
                color="#0F172A",
            )

    if len(x_pos) <= 6:
        chart_ax.set_xticks(x_pos)
        chart_ax.set_xticklabels(x_labels, fontsize=7.5)
    else:
        step = max(1, len(x_pos) // 5)
        ticks = x_pos[::step]
        if ticks[-1] != x_pos[-1]:
            ticks.append(x_pos[-1])
        chart_ax.set_xticks(ticks)
        chart_ax.set_xticklabels([x_labels[i] for i in ticks], fontsize=7.5)

    chart_ax.set_ylabel(i18n.t("chart_ylabel") if i18n else "BMI (kg/m²)", fontsize=9, color="#334155")
    chart_ax.set_ylim(max(0.0, min(min(bmis), 16.0) - 2.0), max(max(bmis), 32.0) + 3.0)
    if len(x_pos) == 1:
        chart_ax.set_xlim(-0.5, 0.5)
    chart_ax.grid(True, linestyle=":", linewidth=0.7, color="#CBD5E1", alpha=0.8)
    chart_ax.legend(
        loc="upper center",
        bbox_to_anchor=(0.5, -0.18),
        ncol=2,
        fontsize=8,
        frameon=True,
    )
    for spine in chart_ax.spines.values():
        spine.set_color("#CBD5E1")

    # Medical disclaimer box
    canvas_ax.add_patch(
        FancyBboxPatch(
            (0.06, 0.065),
            0.88,
            0.095,
            boxstyle="round,pad=0.004,rounding_size=0.008",
            facecolor="#FEFCE8",
            edgecolor="#FDE047",
            linewidth=0.9,
        )
    )
    canvas_ax.text(
        0.075,
        0.140,
        i18n.t("pdf_disclaimer_title") if i18n else "Avertissement médical / Informational Notice",
        color="#854D0E",
        fontsize=9,
        fontweight="bold",
        va="center",
    )
    canvas_ax.text(
        0.075,
        0.102,
        i18n.t("pdf_disclaimer_body") if i18n else MEDICAL_DISCLAIMER_TEXT,
        color="#713F12",
        fontsize=8.2,
        va="center",
        wrap=True,
    )

    # Page footer
    canvas_ax.text(
        0.94,
        0.032,
        i18n.t("pdf_page", page=1, total=total_pages) if i18n else f"Page 1 of {total_pages}",
        color="#64748B",
        fontsize=8.5,
        ha="right",
    )
    return fig


def _draw_history_page(
    user: UserProfile,
    page_records: list[BMIRecord],
    weight_unit: str,
    height_unit: str,
    page_num: int,
    total_pages: int,
    i18n: TranslationManager | None = None,
) -> Figure:
    """Create a paginated history table page for the PDF report."""
    fig = Figure(figsize=(8.27, 11.69), dpi=150)
    fig.patch.set_facecolor("#FFFFFF")

    ax = fig.add_axes([0.0, 0.0, 1.0, 1.0])
    ax.set_axis_off()
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)

    # Compact page header
    ax.text(
        0.06,
        0.935,
        i18n.t("pdf_history_title", name=user.name) if i18n else f"BMI Health Report — Measurement History ({user.name})",
        color="#0F172A",
        fontsize=12.5,
        fontweight="bold",
    )
    ax.plot([0.06, 0.94], [0.920, 0.920], color="#CBD5E1", linewidth=1.0)

    # Table columns
    col_x = [0.06, 0.34, 0.50, 0.66, 0.78]
    col_w = [0.28, 0.16, 0.16, 0.12, 0.16]
    headers = [
        i18n.t("col_date") if i18n else "Date & Time (UTC)",
        i18n.t("col_weight", unit=weight_unit) if i18n else f"Weight ({weight_unit})",
        i18n.t("col_height", unit=height_unit) if i18n else f"Height ({height_unit})",
        i18n.t("col_bmi") if i18n else "BMI",
        i18n.t("col_category") if i18n else "Category",
    ]

    row_h = 0.029
    y_top = 0.875

    # Header row
    ax.add_patch(Rectangle((0.06, y_top), 0.88, row_h, facecolor="#1E293B", edgecolor="none"))
    for cx, cw, title in zip(col_x, col_w, headers):
        ax.text(
            cx + 0.01,
            y_top + row_h / 2,
            title,
            color="#FFFFFF",
            fontsize=9,
            fontweight="bold",
            va="center",
        )

    for idx, rec in enumerate(page_records):
        y = y_top - (idx + 1) * row_h
        bg = "#F8FAFC" if idx % 2 == 1 else "#FFFFFF"
        ax.add_patch(
            Rectangle((0.06, y), 0.88, row_h, facecolor=bg, edgecolor="#E2E8F0", linewidth=0.5)
        )
        cells = [
            _format_ts(rec.recorded_at),
            format_weight(rec.weight_kg, weight_unit),
            format_height(rec.height_m, height_unit),
            f"{rec.bmi:.2f}",
            i18n.translate_category(rec.category) if i18n else rec.category,
        ]
        for cx, val in zip(col_x, cells):
            ax.text(
                cx + 0.01,
                y + row_h / 2,
                val,
                color="#0F172A",
                fontsize=8.5,
                va="center",
            )

    ax.text(
        0.06,
        0.032,
        i18n.t("pdf_footer_note") if i18n else "Informational screening report only — not a medical diagnosis.",
        color="#64748B",
        fontsize=8,
    )
    ax.text(
        0.94,
        0.032,
        i18n.t("pdf_page", page=page_num, total=total_pages) if i18n else f"Page {page_num} of {total_pages}",
        color="#64748B",
        fontsize=8.5,
        ha="right",
    )
    return fig


def export_profile_pdf(
    user: UserProfile,
    records: list[BMIRecord],
    output_path: str | Path,
    weight_unit: str = "kg",
    height_unit: str = "m",
    generated_at: datetime | None = None,
    i18n: TranslationManager | None = None,
) -> Path:
    """Export a single profile's BMI analytics, chart, and paginated history to PDF."""
    _validate_export_inputs(user, records, weight_unit, height_unit)
    ref_time = (
        generated_at.astimezone(timezone.utc)
        if generated_at is not None
        else datetime.now(timezone.utc)
    )
    analytics = compute_profile_analytics(records, reference_time=ref_time)
    chronological = analytics.chronological_records
    history_pages = max(1, ceil(len(chronological) / ROWS_PER_PDF_PAGE))
    total_pages = 1 + history_pages
    target = Path(output_path)

    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        with PdfPages(target) as pdf:
            summary_fig = _draw_summary_page(user, analytics, ref_time, total_pages, i18n=i18n)
            try:
                pdf.savefig(summary_fig)
            finally:
                summary_fig.clear()

            for page_idx in range(history_pages):
                start = page_idx * ROWS_PER_PDF_PAGE
                chunk = chronological[start : start + ROWS_PER_PDF_PAGE]
                hist_fig = _draw_history_page(
                    user,
                    chunk,
                    weight_unit,
                    height_unit,
                    page_num=page_idx + 2,
                    total_pages=total_pages,
                    i18n=i18n,
                )
                try:
                    pdf.savefig(hist_fig)
                finally:
                    hist_fig.clear()
    except OSError as exc:
        raise ExportError(f"Unable to write PDF file '{target}': {exc}") from exc

    return target
