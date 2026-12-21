"""Matplotlib figure generation for BMI evolution charts."""

from __future__ import annotations

from datetime import datetime
from matplotlib.figure import Figure

from app.history_service import BMIRecord
from app.theme_manager import PALETTES, ThemePalette


def _format_timestamp_label(iso_timestamp: str) -> str:
    """Format an ISO-8601 timestamp into a compact readable axis label."""
    try:
        dt = datetime.fromisoformat(iso_timestamp)
        return dt.strftime("%Y-%m-%d\n%H:%M")
    except ValueError:
        return iso_timestamp[:16]


def apply_theme_to_figure(fig: Figure, palette: ThemePalette) -> None:
    """Update an existing Matplotlib Figure's colors in place without rebuilding data."""
    fig.patch.set_facecolor(palette.chart_fig_bg)
    for ax in fig.axes:
        ax.set_facecolor(palette.chart_ax_bg)
        ax.title.set_color(palette.chart_fg)
        ax.yaxis.label.set_color(palette.chart_fg)
        ax.xaxis.label.set_color(palette.chart_fg)
        ax.tick_params(axis="x", colors=palette.chart_fg)
        ax.tick_params(axis="y", colors=palette.chart_fg)

        for spine in ax.spines.values():
            spine.set_color(palette.chart_spine)

        for line in ax.get_lines():
            if line.get_label() == "Recorded BMI":
                line.set_color(palette.chart_line)
                line.set_markerfacecolor(palette.chart_marker_face)
                line.set_markeredgecolor(palette.chart_fig_bg)

        for txt in ax.texts:
            txt.set_color(palette.chart_fg)

        for grid_line in ax.get_xgridlines() + ax.get_ygridlines():
            grid_line.set_color(palette.chart_grid)

        legend = ax.get_legend()
        if legend is not None:
            frame = legend.get_frame()
            frame.set_facecolor(palette.chart_legend_bg)
            frame.set_edgecolor(palette.chart_legend_edge)
            for legend_text in legend.get_texts():
                legend_text.set_color(palette.chart_fg)


def build_bmi_trend_figure(
    user_name: str | None,
    records: list[BMIRecord],
    palette: ThemePalette | None = None,
) -> Figure:
    """Build a Matplotlib Figure showing a single user's chronological BMI trend."""
    pal = palette or PALETTES["light"]
    fig = Figure(figsize=(6.4, 3.2), dpi=96)
    fig.patch.set_facecolor(pal.chart_fig_bg)
    ax = fig.add_subplot(111)
    ax.set_facecolor(pal.chart_ax_bg)

    if not user_name:
        ax.text(
            0.5,
            0.5,
            "No user profile selected.\nCreate or select a profile to track BMI history.",
            ha="center",
            va="center",
            fontsize=9.5,
            color=pal.fg_secondary,
            transform=ax.transAxes,
        )
        ax.set_title("BMI Evolution", fontsize=10.5, fontweight="bold", color=pal.chart_fg, pad=8)
        ax.set_xticks([])
        ax.set_yticks([])
        for spine in ax.spines.values():
            spine.set_color(pal.chart_spine)
        fig.subplots_adjust(left=0.06, right=0.97, top=0.88, bottom=0.08)
        return fig

    if not records:
        ax.text(
            0.5,
            0.5,
            f"No BMI history yet for {user_name}.\nCalculate and save a measurement to plot your trend.",
            ha="center",
            va="center",
            fontsize=9.5,
            color=pal.fg_secondary,
            transform=ax.transAxes,
        )
        ax.set_title(f"BMI Evolution — {user_name}", fontsize=10.5, fontweight="bold", color=pal.chart_fg, pad=8)
        ax.set_xticks([])
        ax.set_yticks([])
        for spine in ax.spines.values():
            spine.set_color(pal.chart_spine)
        fig.subplots_adjust(left=0.06, right=0.97, top=0.88, bottom=0.08)
        return fig

    x_positions = list(range(len(records)))
    bmi_values = [rec.bmi for rec in records]
    x_labels = [_format_timestamp_label(rec.recorded_at) for rec in records]

    # Category threshold reference lines
    ax.axhline(18.5, color="#3B82F6", linestyle="--", linewidth=1.0, alpha=0.85, label="Underweight (<18.5)")
    ax.axhline(25.0, color="#16A34A", linestyle="--", linewidth=1.0, alpha=0.85, label="Overweight (25.0)")
    ax.axhline(30.0, color="#DC2626", linestyle="--", linewidth=1.0, alpha=0.85, label="Obese (30.0)")

    ax.plot(
        x_positions,
        bmi_values,
        color=pal.chart_line,
        linewidth=2.0,
        marker="o",
        markersize=6,
        markerfacecolor=pal.chart_marker_face,
        markeredgecolor=pal.chart_fig_bg,
        markeredgewidth=1.2,
        label="Recorded BMI",
        zorder=4,
    )

    for idx, val in enumerate(bmi_values):
        ax.annotate(
            f"{val:.2f}",
            (idx, val),
            textcoords="offset points",
            xytext=(0, 8),
            ha="center",
            fontsize=8,
            color=pal.chart_fg,
            fontweight="bold",
        )

    ax.set_title(f"BMI Evolution — {user_name}", fontsize=10.5, fontweight="bold", color=pal.chart_fg, pad=8)
    ax.set_ylabel("BMI (kg/m²)", fontsize=8.5, color=pal.chart_fg)

    # Show at most ~5 tick labels to avoid crowding on long histories
    if len(x_positions) <= 5:
        ax.set_xticks(x_positions)
        ax.set_xticklabels(x_labels, fontsize=7.5)
    else:
        step = max(1, len(x_positions) // 4)
        ticks = x_positions[::step]
        if ticks[-1] != x_positions[-1]:
            ticks.append(x_positions[-1])
        ax.set_xticks(ticks)
        ax.set_xticklabels([x_labels[i] for i in ticks], fontsize=7.5)

    y_min = min(min(bmi_values), 16.0) - 2.0
    y_max = max(max(bmi_values), 32.0) + 3.0
    ax.set_ylim(max(0.0, y_min), y_max)
    if len(x_positions) == 1:
        ax.set_xlim(-0.5, 0.5)

    ax.tick_params(axis="x", colors=pal.chart_fg)
    ax.tick_params(axis="y", labelsize=8, colors=pal.chart_fg)
    ax.grid(True, linestyle=":", linewidth=0.7, color=pal.chart_grid, alpha=0.8)
    legend = ax.legend(
        loc="upper center",
        bbox_to_anchor=(0.5, -0.24),
        ncol=2,
        fontsize=7.5,
        frameon=True,
        framealpha=0.95,
    )
    legend.get_frame().set_facecolor(pal.chart_legend_bg)
    legend.get_frame().set_edgecolor(pal.chart_legend_edge)
    for legend_text in legend.get_texts():
        legend_text.set_color(pal.chart_fg)

    for spine in ax.spines.values():
        spine.set_color(pal.chart_spine)

    fig.subplots_adjust(left=0.11, right=0.97, top=0.86, bottom=0.33)
    return fig
