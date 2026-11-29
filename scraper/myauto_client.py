"""
MyAuto.ge Cloudflare-safe JSON API Client.

Uses curl_cffi with Chrome TLS impersonation to query MyAuto.ge's public
search JSON endpoints, extracts location & in-Georgia status, calculates
Georgian customs clearance, and applies dynamic SearchSettings filters.
"""

from __future__ import annotations

import logging
import random
import time
from dataclasses import dataclass, field
from typing import Any

from curl_cffi import requests as cffi_requests

from config import (
    ALLOWED_FUEL_TYPE_IDS,
    EXCLUDE_RIGHT_WHEEL,
    FUEL_TYPE_LABELS,
    MAX_PAGES_PER_MAKE,
    REQUEST_TIMEOUT_SEC,
    TARGET_MODELS,
    SearchSettings,
    TargetModelRule,
)
from customs_calc import calculate_landed_price

logger = logging.getLogger("hybridradar.myauto")

API_PRODUCTS_URL = "https://api2.myauto.ge/ka/products"
API_MODELS_URL = "https://api2.myauto.ge/ka/getManModels"

# Georgian city / market location IDs on MyAuto.ge -> (display_name, normalized_region)
GEORGIA_LOCATION_MAP: dict[int, tuple[str, str]] = {
    2: ("თბილისი", "თბილისი"),
    3: ("ქუთაისი", "ქუთაისი"),
    4: ("ბათუმი", "ბათუმი"),
    7: ("ფოთი", "ფოთი"),
    15: ("რუსთავი", "რუსთავი"),
    21: ("გორი", "გორი"),
    30: ("თელავი", "თელავი"),
    31: ("ზუგდიდი", "ზუგდიდი"),
    34: ("ახალციხე", "სხვა"),
    41: ("ოზურგეთი", "სხვა"),
    48: ("ბორჯომი", "სხვა"),
    53: ("კობულეთი", "ბათუმი"),
    113: ("რუსთავის ავტობაზრობა", "რუსთავი"),
    114: ("კავკასიის ავტომარკეტი", "რუსთავი"),
}

# Known abroad / in-transit location IDs on MyAuto.ge
ABROAD_LOCATION_MAP: dict[int, str] = {
    38: "გზაშია / აშშ",
    39: "საზღვარგარეთ (გერმანია)",
    40: "საზღვარგარეთ (იაპონია)",
    42: "საზღვარგარეთ (ევროპა)",
    56: "გზაშია / კორეა",
    76: "გზაშია",
    81: "გზაშია / აშშ პორტი",
}

ABROAD_DESC_HINTS = (
    "გზაშია",
    "მოდის ფოთ",
    "მოდის ბათუმ",
    "ამერიკაშია",
    "აშშ-შია",
    "კონტეინერშია",
    "in transit",
)

GEAR_TYPE_MAP: dict[int, str] = {
    1: "მექანიკა",
    2: "ავტომატიკა",
    3: "ტიპტრონიკი",
    4: "ვარიატორი (CVT)",
}

# Default engine volume (cc) by model when API returns 0/missing
DEFAULT_CC_BY_MODEL: dict[str, int] = {
    "Camry Hybrid": 2500,
    "Corolla Hybrid": 1800,
    "Prius / Prius Prime": 1800,
    "Accord Hybrid": 2000,
    "Insight": 1500,
    "Niro Hybrid": 1600,
    "Ioniq Hybrid": 1600,
}


@dataclass
class ScrapedCar:
    myauto_id: int
    title: str
    make: str
    model: str
    year: int
    price_usd: int
    customs_cleared: bool
    estimated_customs_usd: int
    total_landed_price_usd: int
    mileage_km: int
    engine_volume_cc: int
    fuel_type: str
    transmission: str
    location: str
    location_name: str
    region: str
    in_georgia: bool
    vin: str | None
    description: str
    url: str
    image_url: str | None
    images: list[str] = field(default_factory=list)
    seller_phone: str | None = None
    rule_notes: str = ""


class MyAutoClient:
    """Cloudflare-resilient MyAuto.ge API scraper."""

    def __init__(self) -> None:
        self.session = cffi_requests.Session(impersonate="chrome")
        self.session.headers.update(
            {
                "Accept": "application/json, text/plain, */*",
                "Accept-Language": "ka-GE,ka;q=0.9,en-US;q=0.8,en;q=0.7",
                "Origin": "https://www.myauto.ge",
                "Referer": "https://www.myauto.ge/",
            }
        )
        self._model_name_cache: dict[int, dict[int, str]] = {}

    def _get_json(self, url: str, params: dict[str, Any] | None = None) -> dict[str, Any] | None:
        for attempt in range(1, 4):
            try:
                resp = self.session.get(url, params=params, timeout=REQUEST_TIMEOUT_SEC)
                if resp.status_code == 200:
                    return resp.json()
                if resp.status_code in (429, 503):
                    wait = 2.5 * attempt + random.uniform(0.5, 1.5)
                    logger.warning("MyAuto HTTP %s on %s (retry in %.1fs)", resp.status_code, url, wait)
                    time.sleep(wait)
                    continue
                logger.warning("MyAuto HTTP %s on %s", resp.status_code, url)
                return None
            except Exception as exc:
                wait = 1.5 * attempt
                logger.warning("Request error on %s (attempt %d/3): %s", url, attempt, exc)
                time.sleep(wait)
        return None

    def _get_model_map(self, man_id: int) -> dict[int, str]:
        """Fetch and cache model_id -> model_name map for a manufacturer."""
        if man_id in self._model_name_cache:
            return self._model_name_cache[man_id]

        data = self._get_json(API_MODELS_URL, params={"man_id": man_id})
        mapping: dict[int, str] = {}
        if data and isinstance(data.get("data"), list):
            for item in data["data"]:
                mid = item.get("model_id")
                mname = item.get("model_name") or item.get("model_group") or ""
                if mid is not None and mname:
                    mapping[int(mid)] = str(mname).strip()

        self._model_name_cache[man_id] = mapping
        return mapping

    @staticmethod
    def _resolve_location(
        item: dict[str, Any],
        customs_cleared: bool,
        description: str,
    ) -> tuple[str, str, bool]:
        """
        Extract (location_name, normalized_region, in_georgia) from MyAuto listing.
        """
        location_id = int(item.get("location_id") or 2)
        if location_id in ABROAD_LOCATION_MAP:
            return ABROAD_LOCATION_MAP[location_id], "საზღვარგარეთ", False

        if location_id in GEORGIA_LOCATION_MAP:
            display_name, region = GEORGIA_LOCATION_MAP[location_id]
        else:
            display_name, region = "საქართველო", "სხვა"

        # If not customs cleared, also check description for explicit in-transit indicators
        if not customs_cleared:
            desc_lower = description.lower()
            if any(hint in desc_lower for hint in ABROAD_DESC_HINTS):
                return "გზაშია / საზღვარგარეთ", "საზღვარგარეთ", False

        return display_name, region, True

    def _match_target_rule(
        self,
        man_id: int,
        raw_model_name: str,
        car_desc: str,
        year: int,
        settings: SearchSettings,
    ) -> TargetModelRule | None:
        """Check if a listing matches any enabled TargetModelRule and dynamic year range."""
        if year < settings.min_year or year > settings.max_year:
            return None

        haystack = f"{raw_model_name} {car_desc[:120]}".lower()
        model_lower = raw_model_name.lower()

        for rule in TARGET_MODELS:
            if rule.man_id != man_id:
                continue
            if not settings.is_rule_enabled(rule):
                continue

            matched_kw = any(kw in model_lower for kw in rule.model_keywords)
            if not matched_kw and not model_lower:
                matched_kw = any(kw in haystack for kw in rule.model_keywords)
            if not matched_kw:
                continue

            if any(ex in model_lower for ex in rule.exclude_keywords):
                continue

            return rule
        return None

    @staticmethod
    def _build_images(item: dict[str, Any]) -> list[str]:
        car_id = item.get("car_id")
        photo = item.get("photo")
        pic_count = int(item.get("pic_number") or 0)
        photo_ver = item.get("photo_ver") or 1
        if not car_id or not photo or pic_count <= 0:
            return []

        max_pics = min(pic_count, 5)
        return [
            f"https://static.tnet.ge/myauto/photos/{photo}/large/{car_id}_{idx}.jpg?v={photo_ver}"
            for idx in range(1, max_pics + 1)
        ]

    @staticmethod
    def _normalize_engine_cc(raw_volume: Any, model_name: str) -> int:
        try:
            val = float(raw_volume or 0)
        except (TypeError, ValueError):
            val = 0.0

        if 0 < val < 10:
            return int(round(val * 1000))
        if 500 <= val <= 7000:
            return int(round(val))
        return DEFAULT_CC_BY_MODEL.get(model_name, 1800)

    @staticmethod
    def _normalize_mileage_km(item: dict[str, Any]) -> int:
        km = item.get("car_run_km")
        if km is not None:
            try:
                return max(0, int(km))
            except (TypeError, ValueError):
                pass

        raw_run = int(item.get("car_run") or 0)
        mileage_type = int(item.get("mileage_type") or 1)
        if mileage_type == 2:
            return int(round(raw_run * 1.60934))
        return max(0, raw_run)

    def _parse_listing(
        self,
        item: dict[str, Any],
        man_id: int,
        make_name: str,
        model_map: dict[int, str],
        settings: SearchSettings,
        allowed_fuel_ids: set[int],
    ) -> ScrapedCar | None:
        try:
            car_id = int(item["car_id"])
        except (KeyError, TypeError, ValueError):
            return None

        # 0. Skip rentals
        if bool(item.get("for_rent")):
            return None

        # 1. Price check
        max_allowed = settings.effective_max_budget_usd
        price_usd = int(round(float(item.get("price_usd") or 0)))
        if price_usd <= 1000 or price_usd > max_allowed:
            return None

        # 2. Fuel type check (dynamic — supports all fuel types)
        fuel_id = int(item.get("fuel_type_id") or 0)
        if fuel_id not in allowed_fuel_ids:
            return None
        fuel_label = FUEL_TYPE_LABELS.get(fuel_id, "Petrol")
        is_hybrid = fuel_id in (6, 10)
        is_electric = fuel_id == 7

        # 3. Right-hand drive check
        right_wheel = bool(item.get("right_wheel"))
        if EXCLUDE_RIGHT_WHEEL and right_wheel:
            return None

        # 4. Year & Make/Model check (supports ALL makes & models!)
        year = int(item.get("prod_year") or 0)
        if year < settings.min_year or year > settings.max_year:
            return None

        model_id = int(item.get("model_id") or 0)
        raw_model_name = model_map.get(model_id, str(item.get("car_model") or "")).strip()
        description = str(item.get("car_desc") or "").strip()

        rule = self._match_target_rule(man_id, raw_model_name, description, year, settings)
        if rule:
            canonical_model = rule.model_name
            rule_notes = rule.notes
        else:
            # Universal make/model match when user selects non-default makes/models
            if settings.target_models:
                full_hay = f"{make_name} {raw_model_name}".lower()
                if not any(
                    tm.lower() in full_hay or (raw_model_name and raw_model_name.lower() in tm.lower())
                    for tm in settings.target_models
                ):
                    return None
            canonical_model = raw_model_name or make_name
            rule_notes = ""

        # 5. Mileage check
        mileage_km = self._normalize_mileage_km(item)
        if mileage_km <= 0 or mileage_km > settings.max_mileage_km:
            return None

        # 6. Transmission check
        gear_id = int(item.get("gear_type_id") or 2)
        transmission = GEAR_TYPE_MAP.get(gear_id, "ავტომატიკა")
        if settings.transmission_filter and settings.transmission_filter != "all":
            if settings.transmission_filter.lower() not in transmission.lower():
                return None

        # 7. Customs clearance filter & Total Landed Price check
        customs_cleared = bool(item.get("customs_passed"))
        if settings.customs_filter == "cleared" and not customs_cleared:
            return None
        if settings.customs_filter == "not_cleared" and customs_cleared:
            return None

        engine_cc = 0 if is_electric else self._normalize_engine_cc(item.get("engine_volume"), canonical_model)
        est_customs_usd, total_landed_usd = calculate_landed_price(
            listed_price_usd=price_usd,
            customs_cleared=customs_cleared,
            year=year,
            engine_volume_cc=engine_cc,
            is_hybrid=is_hybrid,
            right_wheel=right_wheel,
            is_electric=is_electric,
        )

        if total_landed_usd < settings.min_price_usd or total_landed_usd > max_allowed:
            return None

        # 8. Location / Region / In-Georgia filter
        location_name, region, in_georgia = self._resolve_location(
            item=item,
            customs_cleared=customs_cleared,
            description=description,
        )

        if settings.location_filter == "georgia" and not in_georgia:
            return None
        if settings.location_filter == "abroad" and in_georgia:
            return None

        if in_georgia and settings.regions and "ყველა" not in settings.regions:
            if region not in settings.regions and location_name not in settings.regions:
                return None

        images = self._build_images(item)
        vin_raw = str(item.get("vin") or "").strip().upper()
        vin = vin_raw if len(vin_raw) >= 11 else None

        display_model = raw_model_name if raw_model_name else canonical_model
        title = f"{make_name} {display_model} ({year})"

        return ScrapedCar(
            myauto_id=car_id,
            title=title,
            make=make_name,
            model=canonical_model,
            year=year,
            price_usd=price_usd,
            customs_cleared=customs_cleared,
            estimated_customs_usd=est_customs_usd,
            total_landed_price_usd=total_landed_usd,
            mileage_km=mileage_km,
            engine_volume_cc=engine_cc,
            fuel_type=fuel_label,
            transmission=transmission,
            location=location_name,
            location_name=location_name,
            region=region,
            in_georgia=in_georgia,
            vin=vin,
            description=description[:2000],
            url=f"https://www.myauto.ge/ka/pr/{car_id}",
            image_url=images[0] if images else None,
            images=images,
            seller_phone=None,
            rule_notes=rule_notes,
        )

    def scrape_all_targets(self, settings: SearchSettings | None = None) -> tuple[list[ScrapedCar], int]:
        """
        Scrape MyAuto.ge across all enabled target manufacturers & fuel types.
        """
        active_settings = settings or SearchSettings()
        unique_makes = active_settings.get_target_man_ids()
        fuel_ids = active_settings.get_myauto_fuel_ids()
        allowed_fuel_set = set(fuel_ids)
        fuel_param = ".".join(str(fid) for fid in fuel_ids)

        if not unique_makes:
            logger.warning("No target makes enabled in search_settings — skipping scan.")
            return [], 0

        seen_ids: set[int] = set()
        qualified: list[ScrapedCar] = []
        total_scanned = 0

        for man_id, make_name in unique_makes.items():
            logger.info("Scanning %s (man_id=%d, fuels=%s)...", make_name, man_id, fuel_param)
            model_map = self._get_model_map(man_id)

            for page in range(1, MAX_PAGES_PER_MAKE + 1):
                params = {
                    "TypeID": 0,
                    "ForRent": 0,
                    "Mans": str(man_id),
                    "FuelTypes": fuel_param,
                    "CurrencyID": 1,
                    "PriceTo": active_settings.effective_max_budget_usd,
                    "MileageTo": active_settings.max_mileage_km,
                    "ProdYearFrom": active_settings.min_year,
                    "ProdYearTo": active_settings.max_year,
                    "SortOrder": 1,
                    "Page": page,
                }
                if active_settings.min_price_usd > 0:
                    params["PriceFrom"] = active_settings.min_price_usd

                payload = self._get_json(API_PRODUCTS_URL, params=params)
                if not payload:
                    break

                items = payload.get("data", {}).get("items", [])
                if not items:
                    break

                total_scanned += len(items)
                for item in items:
                    car = self._parse_listing(
                        item, man_id, make_name, model_map, active_settings, allowed_fuel_set
                    )
                    if car and car.myauto_id not in seen_ids:
                        seen_ids.add(car.myauto_id)
                        qualified.append(car)

                meta = payload.get("data", {}).get("meta", {})
                last_page = int(meta.get("last_page") or 1)
                if page >= last_page:
                    break

                time.sleep(random.uniform(0.9, 1.8))

            time.sleep(random.uniform(0.6, 1.2))

        logger.info(
            "Scan complete: %d raw listings scanned, %d matched active search settings.",
            total_scanned,
            len(qualified),
        )
        return qualified, total_scanned
