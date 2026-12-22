"""Documented password strength estimation based on search space and length."""

from dataclasses import dataclass
import math

from .config import PasswordOptions
from .validator import validate_options


@dataclass(frozen=True)
class StrengthAssessment:
    """Result of a password strength estimation."""

    level: str
    estimated_bits: float
    pool_size: int
    length: int
    active_categories: int
    methodology: str
    limitations: str


_METHODOLOGY_TEXT = (
    "Estimation fondée sur la taille de l'espace de recherche théorique "
    "L * log2(N) pour un tirage uniforme, combinée à un seuil minimal de longueur."
)

_LIMITATIONS_TEXT = (
    "Cette estimation est un indicateur mathématique approximatif, pas une garantie "
    "de sécurité. La contrainte d'au moins un caractère par catégorie modifie "
    "légèrement l'entropie réelle par rapport à L * log2(N), et le score ne "
    "protège pas contre la réutilisation ou la fuite du mot de passe."
)


def evaluate_strength(options: PasswordOptions) -> StrengthAssessment:
    """Evaluate expected password strength from validated generation options."""
    pools = validate_options(options)
    pool_size = sum(len(pool) for pool in pools.values())
    estimated_bits = round(options.length * math.log2(pool_size), 2)

    if options.length < 8 or estimated_bits < 40.0:
        level = "Faible"
    elif estimated_bits < 60.0:
        level = "Moyen"
    elif estimated_bits < 80.0:
        level = "Fort"
    else:
        level = "Très fort"

    return StrengthAssessment(
        level=level,
        estimated_bits=estimated_bits,
        pool_size=pool_size,
        length=options.length,
        active_categories=len(pools),
        methodology=_METHODOLOGY_TEXT,
        limitations=_LIMITATIONS_TEXT,
    )
