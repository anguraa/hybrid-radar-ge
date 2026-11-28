"""
HybridRadar GE — Central Configuration & Strict Buyer Criteria.

Edit the constants below anytime to adjust budget, target models,
minimum years, mileage limits, or notification thresholds.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


# =============================================================================
# STRICT BUYER CRITERIA
# =============================================================================

# Target budget in USD (total landed price = listed price + estimated customs)
MAX_BUDGET_USD: int = 11_000

# Stretch budget allowed ONLY if AI score >= STRETCH_MIN_AI_SCORE
STRETCH_BUDGET_USD: int = 11_500
STRETCH_MIN_AI_SCORE: float = 8.5

# Mileage limits (in kilometers)
MAX_MILEAGE_KM: int = 200_000
PREFERRED_MILEAGE_KM: int = 160_000

# Minimum Gemini AI score (1.0 - 10.0) required to send a Telegram alert
MIN_AI_SCORE_TO_NOTIFY: float = 7.2

# Minimum AI score required to save a listing to the dashboard
MIN_AI_SCORE_TO_SAVE: float = 5.0

# Reject right-hand drive cars? (In Georgia, customs on RHD is 3x higher)
EXCLUDE_RIGHT_WHEEL: bool = True

# Currency exchange rate for Georgian customs (GEL -> USD)
GEL_TO_USD_RATE: float = float(os.getenv("GEL_TO_USD_RATE", "2.72"))


# =============================================================================
# MYAUTO.GE FUEL TYPE IDs (Hybrid & Plug-in Hybrid ONLY)
# =============================================================================
# MyAuto.ge API fuel_type_id mapping:
#   2 = Petrol, 3 = Diesel, 6 = Hybrid, 7 = Electric, 10 = Plug-in Hybrid
ALLOWED_FUEL_TYPE_IDS: set[int] = {6, 10}
FUEL_TYPE_LABELS: dict[int, str] = {
    6: "Hybrid",
    10: "Plug-in Hybrid",
}


# =============================================================================
# TARGET MODELS & MINIMUM YEARS
# =============================================================================
@dataclass(frozen=True)
class TargetModelRule:
    make: str
    man_id: int  # MyAuto.ge manufacturer ID
    model_name: str
    model_keywords: tuple[str, ...]  # Lowercase substrings matched against MyAuto model name
    exclude_keywords: tuple[str, ...] = ()
    min_year: int = 2008
    notes: str = ""


TARGET_MODELS: list[TargetModelRule] = [
    TargetModelRule(
        make="Toyota",
        man_id=41,
        model_name="Camry Hybrid",
        model_keywords=("camry",),
        min_year=2010,
        notes="Any year within budget; legendary hybrid reliability.",
    ),
    TargetModelRule(
        make="Toyota",
        man_id=41,
        model_name="Corolla Hybrid",
        model_keywords=("corolla",),
        exclude_keywords=("verso", "cross", "fielder", "axio"),
        min_year=2020,
        notes="2020+ E210 generation Corolla Hybrid.",
    ),
    TargetModelRule(
        make="Toyota",
        man_id=41,
        model_name="Prius / Prius Prime",
        model_keywords=("prius",),
        exclude_keywords=("prius c", "aqua", "prius v", "alpha"),
        min_year=2017,
        notes="2017+ 4th-gen Prius or Prius Prime.",
    ),
    TargetModelRule(
        make="Honda",
        man_id=16,
        model_name="Accord Hybrid",
        model_keywords=("accord",),
        min_year=2013,
        notes="Any year within budget; prefer 2014-2018 or compact length if noted, include all good deals.",
    ),
    TargetModelRule(
        make="Honda",
        man_id=16,
        model_name="Insight",
        model_keywords=("insight",),
        min_year=2019,
        notes="2019+ 3rd-gen Honda Insight (Civic-based hybrid).",
    ),
    TargetModelRule(
        make="Kia",
        man_id=21,
        model_name="Niro Hybrid",
        model_keywords=("niro",),
        exclude_keywords=("ev",),
        min_year=2017,
        notes="2017+ Kia Niro Hybrid / PHEV.",
    ),
    TargetModelRule(
        make="Hyundai",
        man_id=17,
        model_name="Ioniq Hybrid",
        model_keywords=("ioniq",),
        exclude_keywords=("ioniq 5", "ioniq 6", "electric"),
        min_year=2019,
        notes="2019+ Hyundai Ioniq Hybrid / PHEV.",
    ),
]


# =============================================================================
# RUNTIME & API SETTINGS (from environment variables / GitHub Secrets)
# =============================================================================

SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_SERVICE_KEY: str = os.getenv("SUPABASE_SERVICE_KEY", "").strip()

GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
TELEGRAM_CHAT_ID: str = os.getenv("TELEGRAM_CHAT_ID", "").strip()

DASHBOARD_URL: str = os.getenv("DASHBOARD_URL", "").strip()

# Scraper behavior
MAX_PAGES_PER_MAKE: int = int(os.getenv("MAX_PAGES_PER_MAKE", "4"))
MAX_AI_ANALYSES_PER_RUN: int = int(os.getenv("MAX_AI_ANALYSES_PER_RUN", "18"))
REQUEST_TIMEOUT_SEC: int = int(os.getenv("REQUEST_TIMEOUT_SEC", "25"))
DRY_RUN: bool = os.getenv("DRY_RUN", "false").lower() in ("1", "true", "yes")
