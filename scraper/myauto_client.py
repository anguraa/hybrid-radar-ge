"""
MyAuto.ge Cloudflare-safe JSON API Client.

Uses curl_cffi with Chrome TLS impersonation to query MyAuto.ge's public
search JSON endpoints, normalizes each vehicle listing, calculates Georgian
customs clearance, and applies strict buyer pre-filters.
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
    MAX_MILEAGE_KM,
    MAX_PAGES_PER_MAKE,
    REQUEST_TIMEOUT_SEC,
    STRETCH_BUDGET_USD,
    TARGET_MODELS,
    TargetModelRule,
)
from customs_calc import calculate_landed_price

logger = logging.getLogger("hybridradar.myauto")

API_PRODUCTS_URL = "https://api2.myauto.ge/ka/products"
API_MODELS_URL = "https://api2.myauto.ge/ka/getManModels"
API_PRODUCT_DETAIL_URL = "https://api2.myauto.ge/ka/products/{car_id}"

# Common MyAuto.ge location IDs -> Georgian city names
LOCATION_MAP: dict[int, str] = {
    2: "თბილისი",
    3: "ქუთაისი",
    4: "ბათუმი",
    7: "ფოთი",
    15: "რუსთავი",
    21: "გორი",
    30: "თელავი",
    31: "ზუგდიდი",
    34: "ახალციხე",
    41: "ოზურგეთი",
    48: "ბორჯომი",
    53: "კობულეთი",
    113: "რუსთავის ავტობაზრობა",
    114: "კავკასიის ავტომარკეტი",
}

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

    def _match_target_rule(
        self,
        man_id: int,
        raw_model_name: str,
        car_desc: str,
        year: int,
    ) -> TargetModelRule | None:
        """Check if a listing matches any configured TargetModelRule."""
        haystack = f"{raw_model_name} {car_desc[:120]}".lower()
        model_lower = raw_model_name.lower()

        for rule in TARGET_MODELS:
            if rule.man_id != man_id:
                continue
            if year < rule.min_year:
                continue

            # Must match at least one positive keyword in model name (or title fallback)
            matched_kw = any(kw in model_lower for kw in rule.model_keywords)
            if not matched_kw and not model_lower:
                matched_kw = any(kw in haystack for kw in rule.model_keywords)
            if not matched_kw:
                continue

            # Must not match any excluded variant (e.g., Corolla Cross, Ioniq 5, Niro EV)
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
            f"https://static.my.ge/myauto/photos/{photo}/large/{car_id}_{idx}.jpg?v={photo_ver}"
            for idx in range(1, max_pics + 1)
        ]

    @staticmethod
    def _normalize_engine_cc(raw_volume: Any, model_name: str) -> int:
        """Normalize MyAuto engine_volume (sometimes 1800, sometimes 1.8) into cc."""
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
        """Convert mileage to kilometers (MyAuto: car_run_km or car_run + mileage_type)."""
        km = item.get("car_run_km")
        if km is not None:
            try:
                return max(0, int(km))
            except (TypeError, ValueError):
                pass

        raw_run = int(item.get("car_run") or 0)
        mileage_type = int(item.get("mileage_type") or 1)  # 1 = km, 2 = miles
        if mileage_type == 2:
            return int(round(raw_run * 1.60934))
        return max(0, raw_run)

    def _parse_listing(
        self,
        item: dict[str, Any],
        man_id: int,
        model_map: dict[int, str],
    ) -> ScrapedCar | None:
        try:
            car_id = int(item["car_id"])
        except (KeyError, TypeError, ValueError):
            return None

        # 1. Price check (must have a valid positive USD price <= stretch budget)
        price_usd = int(round(float(item.get("price_usd") or 0)))
        if price_usd <= 1500 or price_usd > STRETCH_BUDGET_USD:
            return None

        # 2. Fuel type check (Hybrid or Plug-in Hybrid ONLY)
        fuel_id = int(item.get("fuel_type_id") or 0)
        if fuel_id not in ALLOWED_FUEL_TYPE_IDS:
            return None

        # 3. Right-hand drive check
        right_wheel = bool(item.get("right_wheel"))
        if EXCLUDE_RIGHT_WHEEL and right_wheel:
            return None

        # 4. Year & Target Model check
        year = int(item.get("prod_year") or 0)
        model_id = int(item.get("model_id") or 0)
        raw_model_name = model_map.get(model_id, str(item.get("car_model") or ""))
        description = str(item.get("car_desc") or "").strip()

        rule = self._match_target_rule(man_id, raw_model_name, description, year)
        if not rule:
            return None

        # 5. Mileage check (<= 200,000 km)
        mileage_km = self._normalize_mileage_km(item)
        if mileage_km <= 0 or mileage_km > MAX_MILEAGE_KM:
            return None

        # 6. Customs clearance & Total Landed Price check
        customs_cleared = bool(item.get("customs_passed"))
        engine_cc = self._normalize_engine_cc(item.get("engine_volume"), rule.model_name)
        est_customs_usd, total_landed_usd = calculate_landed_price(
            listed_price_usd=price_usd,
            customs_cleared=customs_cleared,
            year=year,
            engine_volume_cc=engine_cc,
            is_hybrid=True,
            right_wheel=right_wheel,
        )

        # Strict landed price rejection (> $11,500)
        if total_landed_usd > STRETCH_BUDGET_USD:
            return None

        # 7. Extract remaining metadata
        images = self._build_images(item)
        location_id = int(item.get("location_id") or 2)
        location = LOCATION_MAP.get(location_id, "საქართველო")
        gear_id = int(item.get("gear_type_id") or 2)
        transmission = GEAR_TYPE_MAP.get(gear_id, "ავტომატიკა")
        vin_raw = str(item.get("vin") or "").strip().upper()
        vin = vin_raw if len(vin_raw) >= 11 else None

        display_model = raw_model_name if raw_model_name else rule.model_name
        title = f"{rule.make} {display_model} ({year})"

        return ScrapedCar(
            myauto_id=car_id,
            title=title,
            make=rule.make,
            model=rule.model_name,
            year=year,
            price_usd=price_usd,
            customs_cleared=customs_cleared,
            estimated_customs_usd=est_customs_usd,
            total_landed_price_usd=total_landed_usd,
            mileage_km=mileage_km,
            engine_volume_cc=engine_cc,
            fuel_type=FUEL_TYPE_LABELS.get(fuel_id, "Hybrid"),
            transmission=transmission,
            location=location,
            vin=vin,
            description=description[:2000],
            url=f"https://www.myauto.ge/ka/pr/{car_id}",
            image_url=images[0] if images else None,
            images=images,
            seller_phone=None,
            rule_notes=rule.notes,
        )

    def scrape_all_targets(self) -> tuple[list[ScrapedCar], int]:
        """
        Scrape MyAuto.ge across all configured target manufacturers.

        Returns:
            (qualified_cars, total_raw_scanned)
        """
        unique_makes: dict[int, str] = {}
        for rule in TARGET_MODELS:
            unique_makes[rule.man_id] = rule.make

        seen_ids: set[int] = set()
        qualified: list[ScrapedCar] = []
        total_scanned = 0

        for man_id, make_name in unique_makes.items():
            logger.info("Scanning %s (man_id=%d)...", make_name, man_id)
            model_map = self._get_model_map(man_id)

            for page in range(1, MAX_PAGES_PER_MAKE + 1):
                params = {
                    "TypeID": 0,            # Cars for sale
                    "ForRent": 0,           # Not rental
                    "Mans": str(man_id),
                    "FuelTypes": "6.10",    # Hybrid (6) & Plug-in Hybrid (10)
                    "CurrencyID": 1,        # USD
                    "PriceTo": STRETCH_BUDGET_USD,
                    "MileageTo": MAX_MILEAGE_KM,
                    "SortOrder": 1,         # Newest listings first
                    "Page": page,
                }
                payload = self._get_json(API_PRODUCTS_URL, params=params)
                if not payload:
                    break

                items = payload.get("data", {}).get("items", [])
                if not items:
                    break

                total_scanned += len(items)
                for item in items:
                    car = self._parse_listing(item, man_id, model_map)
                    if car and car.myauto_id not in seen_ids:
                        seen_ids.add(car.myauto_id)
                        qualified.append(car)

                # Stop paging if we reached the last page
                meta = payload.get("data", {}).get("meta", {})
                last_page = int(meta.get("last_page") or 1)
                if page >= last_page:
                    break

                time.sleep(random.uniform(1.0, 2.0))

            time.sleep(random.uniform(0.8, 1.5))

        logger.info(
            "Scan complete: %d raw listings scanned, %d matched strict criteria.",
            total_scanned,
            len(qualified),
        )
        return qualified, total_scanned
