"""Independent weather alert rules engine and daily bulletin formatter."""

from __future__ import annotations

from dataclasses import dataclass

from weather_app.models import WeatherReport
from weather_app.units import (
    TEMP_CELSIUS,
    WIND_KMH,
    convert_temperature,
    convert_wind_speed,
    format_temperature,
    format_wind_speed,
)
from weather_app.weather_codes import get_weather_code_info

PRIORITY_INFO = "info"
PRIORITY_ATTENTION = "attention"
PRIORITY_IMPORTANT = "important"

THUNDERSTORM_CODES = frozenset({95, 96, 99})
SNOW_CODES = frozenset({71, 73, 75, 77, 85, 86})
FOG_CODES = frozenset({45, 48})


@dataclass(frozen=True, slots=True)
class NotificationThresholds:
    """Centralized indicative thresholds for unusual weather detection."""

    heat_c: float = 35.0
    cold_c: float = 0.0
    wind_kmh: float = 50.0
    gust_kmh: float = 70.0
    precip_mm_h: float = 10.0


@dataclass(frozen=True, slots=True)
class WeatherAlert:
    """Represents a detected unusual weather condition or daily bulletin."""

    condition_key: str
    priority: str
    title: str
    message: str


def evaluate_unusual_weather(
    report: WeatherReport,
    thresholds: NotificationThresholds | None = None,
    lang: str = "en",
) -> list[WeatherAlert]:
    """Evaluate a WeatherReport against indicative thresholds. Never invents missing data."""
    cfg = thresholds or NotificationThresholds()
    cur = report.current
    city = report.location.name
    is_fr = lang.lower().startswith("fr")
    alerts: list[WeatherAlert] = []

    temp_c = convert_temperature(cur.temperature, report.temperature_unit, TEMP_CELSIUS)
    wind_kmh = convert_wind_speed(cur.wind_speed, report.wind_speed_unit, WIND_KMH)
    temp_display = format_temperature(cur.temperature, report.temperature_unit)
    wind_display = format_wind_speed(cur.wind_speed, report.wind_speed_unit)

    if temp_c >= cfg.heat_c:
        alerts.append(
            WeatherAlert(
                condition_key="high_heat",
                priority=PRIORITY_ATTENTION,
                title=f"Chaleur importante — {city}" if is_fr else f"High heat — {city}",
                message=(
                    f"Conditions météo inhabituelles à {city} : température élevée de {temp_display} "
                    f"(donnée de {cur.observed_at}). Hydratez-vous régulièrement."
                    if is_fr
                    else f"Unusual weather in {city}: high temperature of {temp_display} "
                    f"(observed at {cur.observed_at}). Stay hydrated."
                ),
            )
        )
    elif temp_c <= cfg.cold_c:
        alerts.append(
            WeatherAlert(
                condition_key="extreme_cold",
                priority=PRIORITY_ATTENTION,
                title=f"Froid important — {city}" if is_fr else f"Freezing cold — {city}",
                message=(
                    f"Conditions météo inhabituelles à {city} : température basse de {temp_display} "
                    f"(donnée de {cur.observed_at}). Protégez-vous du froid."
                    if is_fr
                    else f"Unusual weather in {city}: low temperature of {temp_display} "
                    f"(observed at {cur.observed_at}). Dress warmly."
                ),
            )
        )

    if cur.wind_gusts is not None:
        gust_kmh = convert_wind_speed(cur.wind_gusts, report.wind_speed_unit, WIND_KMH)
        if gust_kmh >= cfg.gust_kmh:
            gust_disp = format_wind_speed(cur.wind_gusts, report.wind_speed_unit)
            alerts.append(
                WeatherAlert(
                    condition_key="strong_gusts",
                    priority=PRIORITY_IMPORTANT,
                    title=f"Fortes rafales — {city}" if is_fr else f"Strong gusts — {city}",
                    message=(
                        f"Conditions météo inhabituelles à {city} : fortes rafales jusqu'à {gust_disp} "
                        f"(donnée de {cur.observed_at}). Consultez les prévisions avant vos déplacements."
                        if is_fr
                        else f"Unusual weather in {city}: strong wind gusts up to {gust_disp} "
                        f"(observed at {cur.observed_at}). Check forecasts before traveling."
                    ),
                )
            )

    if wind_kmh >= cfg.wind_kmh:
        alerts.append(
            WeatherAlert(
                condition_key="strong_wind",
                priority=PRIORITY_ATTENTION,
                title=f"Vent fort — {city}" if is_fr else f"Strong wind — {city}",
                message=(
                    f"Conditions météo inhabituelles à {city} : vent fort de {wind_display} "
                    f"(donnée de {cur.observed_at}). Soyez prudent lors de vos déplacements."
                    if is_fr
                    else f"Unusual weather in {city}: strong wind of {wind_display} "
                    f"(observed at {cur.observed_at}). Use caution outdoors."
                ),
            )
        )

    if cur.precipitation is not None and cur.precipitation >= cfg.precip_mm_h:
        alerts.append(
            WeatherAlert(
                condition_key="heavy_rain",
                priority=PRIORITY_ATTENTION,
                title=f"Pluie importante — {city}" if is_fr else f"Heavy precipitation — {city}",
                message=(
                    f"Conditions météo inhabituelles à {city} : précipitations de {cur.precipitation:.1f} mm/h "
                    f"(donnée de {cur.observed_at}). Prévoyez un équipement adapté."
                    if is_fr
                    else f"Unusual weather in {city}: precipitation of {cur.precipitation:.1f} mm/h "
                    f"(observed at {cur.observed_at}). Plan accordingly."
                ),
            )
        )

    code_desc = get_weather_code_info(cur.weather_code).description(lang)
    if cur.weather_code in THUNDERSTORM_CODES:
        alerts.append(
            WeatherAlert(
                condition_key="thunderstorm",
                priority=PRIORITY_IMPORTANT,
                title=f"Orage détecté — {city}" if is_fr else f"Thunderstorm — {city}",
                message=(
                    f"Conditions météo inhabituelles à {city} : {code_desc} "
                    f"(donnée de {cur.observed_at}). Évitez les zones exposées."
                    if is_fr
                    else f"Unusual weather in {city}: {code_desc} "
                    f"(observed at {cur.observed_at}). Avoid exposed areas."
                ),
            )
        )
    elif cur.weather_code in SNOW_CODES:
        alerts.append(
            WeatherAlert(
                condition_key="snow",
                priority=PRIORITY_ATTENTION,
                title=f"Neige — {city}" if is_fr else f"Snow — {city}",
                message=(
                    f"Conditions météo inhabituelles à {city} : {code_desc} "
                    f"(donnée de {cur.observed_at}). Anticipez vos déplacements."
                    if is_fr
                    else f"Unusual weather in {city}: {code_desc} "
                    f"(observed at {cur.observed_at}). Allow extra travel time."
                ),
            )
        )
    elif cur.weather_code in FOG_CODES:
        alerts.append(
            WeatherAlert(
                condition_key="fog",
                priority=PRIORITY_ATTENTION,
                title=f"Brouillard — {city}" if is_fr else f"Fog — {city}",
                message=(
                    f"Conditions météo inhabituelles à {city} : {code_desc} "
                    f"(donnée de {cur.observed_at}). Visibilité réduite sur la route."
                    if is_fr
                    else f"Unusual weather in {city}: {code_desc} "
                    f"(observed at {cur.observed_at}). Reduced visibility on roads."
                ),
            )
        )

    return alerts


def build_daily_bulletin(report: WeatherReport, lang: str = "en") -> WeatherAlert:
    """Build the daily weather bulletin exclusively from available WeatherReport data."""
    cur = report.current
    city = report.location.name
    is_fr = lang.lower().startswith("fr")
    temp_s = format_temperature(cur.temperature, report.temperature_unit, 0)
    feels_s = format_temperature(cur.apparent_temperature, report.temperature_unit, 0)
    wind_s = format_wind_speed(cur.wind_speed, report.wind_speed_unit, 0)
    desc = get_weather_code_info(cur.weather_code).description(lang)

    if is_fr:
        msg = (
            f"Bonjour ! Météo du jour à {city} : {temp_s} (ressenti {feels_s}), "
            f"humidité {cur.humidity:.0f} %, vent {wind_s}, {desc.lower()}. "
            f"Consultez les prévisions avant de sortir."
        )
        title = f"Bulletin météo du jour — {city}"
    else:
        msg = (
            f"Good morning! Today's weather in {city}: {temp_s} (feels like {feels_s}), "
            f"humidity {cur.humidity:.0f}%, wind {wind_s}, {desc.lower()}. "
            f"Check the forecast before heading out."
        )
        title = f"Daily Weather Bulletin — {city}"

    return WeatherAlert(
        condition_key="daily_bulletin",
        priority=PRIORITY_INFO,
        title=title,
        message=msg,
    )


def build_unavailable_bulletin(city_name: str, lang: str = "en") -> WeatherAlert:
    """Build fallback bulletin when live weather data cannot be retrieved."""
    is_fr = lang.lower().startswith("fr")
    if is_fr:
        return WeatherAlert(
            condition_key="daily_bulletin_unavailable",
            priority=PRIORITY_INFO,
            title=f"Bulletin météo indisponible — {city_name}",
            message="Bulletin météo indisponible : impossible de récupérer les informations météorologiques pour votre ville.",
        )
    return WeatherAlert(
        condition_key="daily_bulletin_unavailable",
        priority=PRIORITY_INFO,
        title=f"Weather bulletin unavailable — {city_name}",
        message="Weather bulletin unavailable: unable to retrieve weather information for your city.",
    )
