"""WMO Weather interpretation code mappings (Open-Meteo Table 4677)."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class WeatherCodeInfo:
    """Metadata for a WMO weather interpretation code."""

    code: int
    description_en: str
    description_fr: str
    category: str
    indicator: str

    def description(self, lang: str = "en") -> str:
        """Return localized description ('fr' or 'en')."""
        return self.description_fr if lang.lower().startswith("fr") else self.description_en


# Verified against Open-Meteo official documentation (WMO Code Table 4677).
# Indicators use Windows-compatible Unicode symbols.
_WMO_CODES: dict[int, WeatherCodeInfo] = {
    0: WeatherCodeInfo(0, "Clear sky", "Ciel dégagé", "clear", "☀"),
    1: WeatherCodeInfo(1, "Mainly clear", "Principalement dégagé", "cloudy", "🌤"),
    2: WeatherCodeInfo(2, "Partly cloudy", "Partiellement nuageux", "cloudy", "⛅"),
    3: WeatherCodeInfo(3, "Overcast", "Couvert", "cloudy", "☁"),
    45: WeatherCodeInfo(45, "Fog", "Brouillard", "fog", "🌫"),
    48: WeatherCodeInfo(48, "Depositing rime fog", "Brouillard givrant", "fog", "🌫"),
    51: WeatherCodeInfo(51, "Light drizzle", "Bruine légère", "drizzle", "🌦"),
    53: WeatherCodeInfo(53, "Moderate drizzle", "Bruine modérée", "drizzle", "🌦"),
    55: WeatherCodeInfo(55, "Dense drizzle", "Bruine dense", "drizzle", "🌧"),
    56: WeatherCodeInfo(56, "Light freezing drizzle", "Bruine verglaçante légère", "freezing_drizzle", "🌧"),
    57: WeatherCodeInfo(57, "Dense freezing drizzle", "Bruine verglaçante dense", "freezing_drizzle", "🌧"),
    61: WeatherCodeInfo(61, "Slight rain", "Pluie faible", "rain", "🌧"),
    63: WeatherCodeInfo(63, "Moderate rain", "Pluie modérée", "rain", "🌧"),
    65: WeatherCodeInfo(65, "Heavy rain", "Pluie forte", "rain", "🌧"),
    66: WeatherCodeInfo(66, "Light freezing rain", "Pluie verglaçante légère", "freezing_rain", "🌧"),
    67: WeatherCodeInfo(67, "Heavy freezing rain", "Pluie verglaçante forte", "freezing_rain", "🌧"),
    71: WeatherCodeInfo(71, "Slight snow fall", "Chute de neige faible", "snow", "❄"),
    73: WeatherCodeInfo(73, "Moderate snow fall", "Chute de neige modérée", "snow", "❄"),
    75: WeatherCodeInfo(75, "Heavy snow fall", "Chute de neige forte", "snow", "❄"),
    77: WeatherCodeInfo(77, "Snow grains", "Grains de neige", "snow", "❄"),
    80: WeatherCodeInfo(80, "Slight rain showers", "Averses faibles", "showers", "🌦"),
    81: WeatherCodeInfo(81, "Moderate rain showers", "Averses modérées", "showers", "🌧"),
    82: WeatherCodeInfo(82, "Violent rain showers", "Averses violentes", "showers", "🌧"),
    85: WeatherCodeInfo(85, "Slight snow showers", "Averses de neige faibles", "snow_showers", "❄"),
    86: WeatherCodeInfo(86, "Heavy snow showers", "Averses de neige fortes", "snow_showers", "❄"),
    95: WeatherCodeInfo(95, "Thunderstorm: Slight or moderate", "Orage faible ou modéré", "thunderstorm", "⛈"),
    96: WeatherCodeInfo(96, "Thunderstorm with slight hail", "Orage avec grêle légère", "thunderstorm_hail", "⛈"),
    99: WeatherCodeInfo(99, "Thunderstorm with heavy hail", "Orage avec forte grêle", "thunderstorm_hail", "⛈"),
}


def get_weather_code_info(code: int) -> WeatherCodeInfo:
    """Return WeatherCodeInfo for a WMO code, with a safe fallback for unknown codes."""
    if code in _WMO_CODES:
        return _WMO_CODES[code]
    return WeatherCodeInfo(
        code=code,
        description_en=f"Unknown condition (code {code})",
        description_fr=f"Condition inconnue (code {code})",
        category="unknown",
        indicator="•",
    )


def all_supported_codes() -> tuple[int, ...]:
    """Return all explicitly mapped WMO weather codes."""
    return tuple(_WMO_CODES.keys())
