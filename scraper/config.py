"""
HybridRadar GE — Central Configuration & Strict Buyer Criteria.

Edit the constants below anytime to adjust budget, target models,
minimum years, mileage limits, or notification thresholds.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from urllib.parse import urlsplit
from dotenv import load_dotenv

load_dotenv()


def normalize_supabase_url(raw: str) -> str:
    """Ensure SUPABASE_URL is strictly https://<project>.supabase.co with no extra path (fixes PGRST125)."""
    cleaned = raw.strip().strip('"').strip("'").rstrip("/")
    if not cleaned:
        return ""
    if not cleaned.startswith(("http://", "https://")):
        cleaned = f"https://{cleaned}"
    parsed = urlsplit(cleaned)
    if parsed.scheme and parsed.netloc:
        return f"{parsed.scheme}://{parsed.netloc}"
    return cleaned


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
# MYAUTO.GE FUEL TYPE IDs (All Fuel Types Supported)
# =============================================================================
# MyAuto.ge API fuel_type_id mapping:
#   2 = Petrol, 3 = Diesel, 6 = Hybrid, 7 = Electric, 8/9 = CNG/LPG, 10 = Plug-in Hybrid
ALLOWED_FUEL_TYPE_IDS: set[int] = {2, 3, 6, 7, 8, 9, 10}
FUEL_TYPE_LABELS: dict[int, str] = {
    2: "Petrol",
    3: "Diesel",
    6: "Hybrid",
    7: "Electric",
    8: "CNG/LPG",
    9: "CNG/LPG",
    10: "Plug-in Hybrid",
}

FUEL_LABEL_TO_IDS: dict[str, list[int]] = {
    "petrol": [2],
    "diesel": [3],
    "hybrid": [6],
    "electric": [7],
    "cng/lpg": [8, 9],
    "plug-in hybrid": [10],
}

# All 26 Top Georgian Market Manufacturers (MyAuto.ge man_id)
ALL_MANUFACTURERS: dict[str, int] = {
    "Toyota": 41,
    "Honda": 16,
    "Mercedes-Benz": 25,
    "BMW": 3,
    "Lexus": 23,
    "Hyundai": 17,
    "Kia": 21,
    "Ford": 12,
    "Volkswagen": 42,
    "Audi": 2,
    "Subaru": 39,
    "Mazda": 24,
    "Nissan": 29,
    "Chevrolet": 5,
    "Mitsubishi": 27,
    "Porsche": 33,
    "Jeep": 20,
    "Volvo": 43,
    "Land Rover": 22,
    "Tesla": 109,
    "BYD": 121,
    "Opel": 30,
    "Skoda": 37,
    "Suzuki": 40,
    "Mini": 26,
    "Infiniti": 18,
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

SUPABASE_URL: str = normalize_supabase_url(
    os.getenv("SUPABASE_URL") or os.getenv("VITE_SUPABASE_URL") or ""
)
SUPABASE_SERVICE_KEY: str = (
    os.getenv("SUPABASE_SERVICE_KEY")
    or os.getenv("SUPABASE_KEY")
    or os.getenv("SUPABASE_ANON_KEY")
    or ""
).strip().strip('"').strip("'")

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


# =============================================================================
# DYNAMIC SEARCH SETTINGS (synced from Supabase `public.search_settings`)
# =============================================================================

DEFAULT_TARGET_MODEL_LABELS: list[str] = [
    "Toyota Camry Hybrid",
    "Toyota Corolla Hybrid",
    "Honda Accord Hybrid",
    "Honda Insight",
    "Kia Niro Hybrid",
    "Hyundai Ioniq Hybrid",
    "Toyota Prius",
]


@dataclass
class SearchSettings:
    min_price_usd: int = 0
    max_price_usd: int = MAX_BUDGET_USD
    stretch_budget_usd: int = STRETCH_BUDGET_USD
    min_year: int = 2014
    max_year: int = 2026
    max_mileage_km: int = MAX_MILEAGE_KM
    customs_filter: str = "all"       # 'all' | 'cleared' | 'not_cleared'
    location_filter: str = "all"      # 'all' | 'georgia' | 'abroad'
    regions: list[str] = field(default_factory=lambda: ["ყველა"])
    makes: list[str] = field(default_factory=lambda: ["ყველა"])
    fuel_types: list[str] = field(default_factory=lambda: ["Hybrid", "Plug-in Hybrid"])
    transmission_filter: str = "all"
    target_models: list[str] = field(default_factory=lambda: list(DEFAULT_TARGET_MODEL_LABELS))
    min_ai_score: float = 7.0

    @property
    def effective_max_budget_usd(self) -> int:
        return max(self.max_price_usd, self.stretch_budget_usd)

    def get_myauto_fuel_ids(self) -> list[int]:
        if not self.fuel_types or "ყველა" in self.fuel_types:
            return [2, 3, 6, 7, 8, 9, 10]
        ids: list[int] = []
        for f in self.fuel_types:
            ids.extend(FUEL_LABEL_TO_IDS.get(f.strip().lower(), []))
        return sorted(set(ids)) or [6, 10]

    def get_target_man_ids(self) -> dict[int, str]:
        """Return {man_id: make_name} to scrape based on makes + target_models."""
        result: dict[int, str] = {}
        if self.makes and "ყველა" not in self.makes:
            for make in self.makes:
                for k, mid in ALL_MANUFACTURERS.items():
                    if k.lower() == make.strip().lower():
                        result[mid] = k
        if self.target_models:
            for model_label in self.target_models:
                ml = model_label.strip().lower()
                for k, mid in ALL_MANUFACTURERS.items():
                    if ml.startswith(k.lower()):
                        result[mid] = k
        if not result:
            # Default hybrid core makes
            for rule in TARGET_MODELS:
                result[rule.man_id] = rule.make
        return result

    def is_rule_enabled(self, rule: TargetModelRule) -> bool:
        """Check whether a TargetModelRule is enabled in dynamic target_models."""
        if not self.target_models:
            return True
        enabled_lower = {m.strip().lower() for m in self.target_models}
        full_name = f"{rule.make} {rule.model_name}".lower()
        for label in enabled_lower:
            if label == full_name or label in full_name or full_name in label:
                return True
        return False

    @classmethod
    def from_db_row(cls, row: dict) -> "SearchSettings":
        raw_regions = row.get("regions")
        regions = (
            [str(r).strip() for r in raw_regions if str(r).strip()]
            if isinstance(raw_regions, list) and raw_regions
            else ["ყველა"]
        )
        raw_makes = row.get("makes")
        makes = (
            [str(m).strip() for m in raw_makes if str(m).strip()]
            if isinstance(raw_makes, list) and raw_makes
            else ["ყველა"]
        )
        raw_fuels = row.get("fuel_types")
        fuel_types = (
            [str(f).strip() for f in raw_fuels if str(f).strip()]
            if isinstance(raw_fuels, list) and raw_fuels
            else ["ყველა"]
        )
        raw_models = row.get("target_models")
        models = (
            [str(m).strip() for m in raw_models if str(m).strip()]
            if isinstance(raw_models, list)
            else list(DEFAULT_TARGET_MODEL_LABELS)
        )
        customs = str(row.get("customs_filter") or "all").strip().lower()
        if customs not in ("all", "cleared", "not_cleared"):
            customs = "all"
        loc = str(row.get("location_filter") or "all").strip().lower()
        if loc not in ("all", "georgia", "abroad"):
            loc = "all"
        trans = str(row.get("transmission_filter") or "all").strip()

        return cls(
            min_price_usd=max(0, int(row.get("min_price_usd") or 0)),
            max_price_usd=max(1000, int(row.get("max_price_usd") or MAX_BUDGET_USD)),
            stretch_budget_usd=max(1000, int(row.get("stretch_budget_usd") or STRETCH_BUDGET_USD)),
            min_year=max(1995, int(row.get("min_year") or 2014)),
            max_year=max(1995, int(row.get("max_year") or 2026)),
            max_mileage_km=max(10000, int(row.get("max_mileage_km") or MAX_MILEAGE_KM)),
            customs_filter=customs,
            location_filter=loc,
            regions=regions,
            makes=makes,
            fuel_types=fuel_types,
            transmission_filter=trans,
            target_models=models,
            min_ai_score=max(1.0, min(10.0, float(row.get("min_ai_score") or 7.0))),
        )

