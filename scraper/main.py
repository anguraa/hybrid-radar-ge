"""
HybridRadar GE — Main Autonomous Scraper & AI Hunter Pipeline.

Reads dynamic search settings from Supabase (`public.search_settings`, id=1)
on every run (falling back to config.py defaults), scrapes MyAuto.ge,
evaluates with Gemini AI, saves to Supabase, and sends Telegram alerts.
"""

from __future__ import annotations

import argparse
import logging
import sys
from datetime import datetime, timezone
from typing import Any

from ai_analyzer import CarAIAnalyzer
from config import (
    DRY_RUN,
    MAX_AI_ANALYSES_PER_RUN,
    MAX_BUDGET_USD,
    MIN_AI_SCORE_TO_SAVE,
    STRETCH_BUDGET_USD,
    STRETCH_MIN_AI_SCORE,
    SearchSettings,
)
from customs_calc import estimate_customs
from db import SupabaseDB
from myauto_client import MyAutoClient, ScrapedCar
from telegram_notifier import TelegramNotifier

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("hybridradar.main")


def passes_final_budget_rule(
    total_landed_usd: int,
    ai_score: float,
    max_budget_usd: int = MAX_BUDGET_USD,
    stretch_budget_usd: int = STRETCH_BUDGET_USD,
) -> bool:
    """
    Dynamic Buyer Budget Rule:
      - <= max_budget_usd: always allowed (subject to min save score)
      - (max_budget_usd, stretch_budget_usd]: allowed ONLY if ai_score >= 8.5
      - > max(max_budget_usd, stretch_budget_usd): always rejected
    """
    if total_landed_usd <= max_budget_usd:
        return True
    if total_landed_usd <= stretch_budget_usd and ai_score >= STRETCH_MIN_AI_SCORE:
        return True
    return False


def build_db_record(
    car: ScrapedCar,
    ai_result: Any,
    previous_price_usd: int | None = None,
    price_dropped: bool = False,
) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    return {
        "myauto_id": car.myauto_id,
        "title": car.title,
        "make": car.make,
        "model": car.model,
        "year": car.year,
        "price_usd": car.price_usd,
        "previous_price_usd": previous_price_usd,
        "price_dropped": price_dropped,
        "customs_cleared": car.customs_cleared,
        "estimated_customs_usd": car.estimated_customs_usd,
        "total_landed_price_usd": car.total_landed_price_usd,
        "mileage_km": car.mileage_km,
        "engine_volume_cc": car.engine_volume_cc,
        "fuel_type": car.fuel_type,
        "transmission": car.transmission,
        "location": car.location_name,
        "location_name": car.location_name,
        "in_georgia": car.in_georgia,
        "status": "active",
        "vin": car.vin,
        "description": car.description,
        "url": car.url,
        "image_url": car.image_url,
        "images": car.images,
        "seller_phone": car.seller_phone,
        "ai_score": ai_result.score,
        "ai_verdict": ai_result.verdict,
        "ai_summary_ka": ai_result.summary_ka,
        "ai_pros_ka": ai_result.pros_ka,
        "ai_cons_ka": ai_result.cons_ka,
        "ai_red_flags_ka": ai_result.red_flags_ka,
        "last_seen_at": now_iso,
    }


def run_self_test() -> int:
    """Offline smoke test for customs calculator, SearchSettings & budget rules."""
    logger.info("Running HybridRadar GE offline self-test...")

    est_young = estimate_customs(year=2021, engine_volume_cc=1800, is_hybrid=True, current_year=2026)
    assert est_young.hybrid_discount_applied is True
    assert 300 <= est_young.total_usd <= 1200

    est_older = estimate_customs(year=2016, engine_volume_cc=2500, is_hybrid=True, current_year=2026)
    assert est_older.hybrid_discount_applied is False
    assert 900 <= est_older.total_usd <= 2200

    assert passes_final_budget_rule(10_800, 7.2) is True
    assert passes_final_budget_rule(11_400, 8.4) is False
    assert passes_final_budget_rule(11_400, 8.6) is True
    assert passes_final_budget_rule(11_600, 9.8) is False

    # Verify dynamic SearchSettings parsing
    s = SearchSettings.from_db_row(
        {
            "min_price_usd": 5000,
            "max_price_usd": 12000,
            "stretch_budget_usd": 12500,
            "min_year": 2016,
            "max_year": 2025,
            "max_mileage_km": 170000,
            "customs_filter": "cleared",
            "location_filter": "georgia",
            "regions": ["თბილისი", "რუსთავი"],
            "target_models": ["Toyota Camry Hybrid", "Toyota Prius"],
            "min_ai_score": 7.5,
        }
    )
    assert s.max_price_usd == 12000 and s.customs_filter == "cleared" and s.min_ai_score == 7.5

    from config import normalize_supabase_url
    assert normalize_supabase_url("https://abc.supabase.co/rest/v1/") == "https://abc.supabase.co"
    assert normalize_supabase_url("https://abc.supabase.co/") == "https://abc.supabase.co"
    assert normalize_supabase_url("abc.supabase.co/rest/v1/cars") == "https://abc.supabase.co"

    logger.info(
        "Self-test PASSED! 2021 1.8L Hybrid customs ≈ $%d | 2016 2.5L Hybrid customs ≈ $%d",
        est_young.total_usd,
        est_older.total_usd,
    )
    return 0


def run_pipeline(dry_run: bool = False) -> int:
    started_at = datetime.now(timezone.utc)
    effective_dry_run = dry_run or DRY_RUN
    logger.info("Starting HybridRadar GE pipeline (dry_run=%s)...", effective_dry_run)

    client = MyAutoClient()
    analyzer = CarAIAnalyzer()
    db = SupabaseDB()
    notifier = TelegramNotifier()

    # Verify Supabase connection BEFORE scraping/notifying to prevent duplicate Telegram spam!
    if not effective_dry_run:
        db_ok, db_msg = db.health_check()
        if not db_ok:
            logger.error("CRITICAL: Supabase connection failed: %s", db_msg)
            logger.error(
                "Aborting run to prevent duplicate Telegram spam. "
                "Please verify SUPABASE_URL and SUPABASE_SERVICE_KEY in GitHub Secrets."
            )
            return 1

        # Reply to any pending /start or /myfilters commands sent to the Telegram bot
        replied = notifier.process_bot_commands(db)
        if replied:
            logger.info("Replied to %d interactive Telegram bot commands.", replied)

    # Load dynamic search settings from Supabase (or defaults)
    search_settings = db.get_search_settings()
    subscribed_users = db.get_subscribed_users() if not effective_dry_run else []
    if subscribed_users:
        logger.info("Found %d subscribed users with personal Telegram filters.", len(subscribed_users))
        scrape_settings = _merge_scrape_settings(search_settings, subscribed_users)
    else:
        scrape_settings = search_settings

    new_saved = 0
    db_save_failures = 0
    price_drops_found = 0
    alerts_sent = 0
    ai_calls = 0

    try:
        candidates, total_scanned = client.scrape_all_targets(scrape_settings)
    except Exception as exc:
        logger.exception("Fatal scrape error: %s", exc)
        if not effective_dry_run:
            db.record_scrape_run(
                started_at=started_at,
                total_scanned=0,
                candidates_filtered=0,
                new_saved=0,
                price_drops_found=0,
                alerts_sent=0,
                status="error",
                error_message=str(exc)[:500],
            )
        return 1

    candidates.sort(key=lambda c: c.total_landed_price_usd)

    for car in candidates:
        existing = db.get_existing_car(car.myauto_id) if db.is_connected else None
        is_price_drop = False
        previous_price: int | None = None

        if existing:
            if existing.get("is_ignored"):
                continue

            old_price = int(existing.get("price_usd") or 0)
            if old_price > 0 and car.price_usd < old_price - 50:
                is_price_drop = True
                previous_price = old_price
                price_drops_found += 1
                logger.info(
                    "Price drop detected on #%d (%s): $%d -> $%d",
                    car.myauto_id,
                    car.title,
                    old_price,
                    car.price_usd,
                )
            else:
                if not effective_dry_run:
                    db.touch_last_seen(car.myauto_id)
                continue

        if ai_calls >= MAX_AI_ANALYSES_PER_RUN:
            logger.info(
                "Reached MAX_AI_ANALYSES_PER_RUN (%d) — deferring remaining cars to next run.",
                MAX_AI_ANALYSES_PER_RUN,
            )
            break

        ai_calls += 1
        ai_result = analyzer.analyze(car)

        if not passes_final_budget_rule(
            car.total_landed_price_usd,
            ai_result.score,
            max_budget_usd=scrape_settings.max_price_usd,
            stretch_budget_usd=scrape_settings.stretch_budget_usd,
        ):
            logger.info(
                "Skipped #%d (%s): landed $%d requires score >= %.1f (got %.1f)",
                car.myauto_id,
                car.title,
                car.total_landed_price_usd,
                STRETCH_MIN_AI_SCORE,
                ai_result.score,
            )
            continue

        if ai_result.score < MIN_AI_SCORE_TO_SAVE:
            logger.info(
                "Skipped #%d (%s): AI score %.1f below save threshold %.1f",
                car.myauto_id,
                car.title,
                ai_result.score,
                MIN_AI_SCORE_TO_SAVE,
            )
            continue

        record = build_db_record(
            car=car,
            ai_result=ai_result,
            previous_price_usd=previous_price,
            price_dropped=is_price_drop,
        )

        if effective_dry_run:
            logger.info(
                "[DRY RUN] Would save #%d | %s | %s | Landed $%d | Score %.1f (%s)",
                car.myauto_id,
                car.title,
                car.location_name,
                car.total_landed_price_usd,
                ai_result.score,
                ai_result.verdict,
            )
            new_saved += 1
            continue

        saved = False
        if db.is_connected:
            saved = db.upsert_car(record)
            if saved:
                new_saved += 1
            else:
                db_save_failures += 1
                logger.error(
                    "Database upsert failed for #%d (%s) — skipping Telegram alert to prevent spam!",
                    car.myauto_id,
                    car.title,
                )
                continue

        should_notify = saved and (
            is_price_drop
            or (
                ai_result.score >= search_settings.min_ai_score
                and not (existing and existing.get("notified_telegram"))
            )
        )
        # Send to default admin TELEGRAM_CHAT_ID (when not already covered by a subscribed user)
        subscribed_chat_ids = {str(u.get("telegram_chat_id") or "").strip() for u in subscribed_users}
        if (
            should_notify
            and notifier.is_configured
            and notifier.chat_id not in subscribed_chat_ids
        ):
            if notifier.send_deal_alert(record, is_price_drop=is_price_drop, is_pro=True):
                alerts_sent += 1
                db.mark_notified(car.myauto_id)

    # Multi-user Free/PRO personalized Telegram dispatch
    if not effective_dry_run and subscribed_users:
        alerts_sent += _dispatch_multi_user_alerts(db, notifier, subscribed_users)

    if not effective_dry_run:
        db.record_scrape_run(
            started_at=started_at,
            total_scanned=total_scanned,
            candidates_filtered=len(candidates),
            new_saved=new_saved,
            price_drops_found=price_drops_found,
            alerts_sent=alerts_sent,
            status="success" if db_save_failures == 0 else "partial_db_error",
            error_message=(
                f"{db_save_failures} cars failed to save to Supabase"
                if db_save_failures > 0
                else None
            ),
        )

    logger.info(
        "Pipeline finished: scanned=%d, candidates=%d, saved=%d, db_failures=%d, price_drops=%d, telegram_alerts=%d",
        total_scanned,
        len(candidates),
        new_saved,
        db_save_failures,
        price_drops_found,
        alerts_sent,
    )
    if db_save_failures > 0 and new_saved == 0:
        logger.error("CRITICAL: All database writes failed (%d failures). Failing job.", db_save_failures)
        return 1
    return 0


def _merge_scrape_settings(
    base: SearchSettings,
    users: list[dict[str, Any]],
) -> SearchSettings:
    """Compute the broadest union of settings across all subscribed users so nobody misses matching cars."""
    all_settings = [base] + [u["settings"] for u in users if u.get("settings")]
    merged_models: list[str] = []
    seen_models: set[str] = set()
    merged_makes: list[str] = []
    merged_fuels: list[str] = []

    for s in all_settings:
        for m in s.target_models:
            if m not in seen_models:
                seen_models.add(m)
                merged_models.append(m)
        for mk in s.makes:
            if mk not in merged_makes:
                merged_makes.append(mk)
        for fl in s.fuel_types:
            if fl not in merged_fuels:
                merged_fuels.append(fl)

    customs_values = {s.customs_filter for s in all_settings}
    loc_values = {s.location_filter for s in all_settings}

    # If any user wants all models for a make, leave target_models open during scrape
    any_open_models = any(len(s.target_models) == 0 for s in all_settings)

    return SearchSettings(
        min_price_usd=min(s.min_price_usd for s in all_settings),
        max_price_usd=max(s.max_price_usd for s in all_settings),
        stretch_budget_usd=max(s.stretch_budget_usd for s in all_settings),
        min_year=min(s.min_year for s in all_settings),
        max_year=max(s.max_year for s in all_settings),
        max_mileage_km=max(s.max_mileage_km for s in all_settings),
        customs_filter=next(iter(customs_values)) if len(customs_values) == 1 else "all",
        location_filter=next(iter(loc_values)) if len(loc_values) == 1 else "all",
        regions=["ყველა"],
        makes=["ყველა"] if "ყველა" in merged_makes else (merged_makes or ["ყველა"]),
        fuel_types=["ყველა"] if "ყველა" in merged_fuels else (merged_fuels or ["ყველა"]),
        transmission_filter="all",
        target_models=[] if any_open_models else (merged_models or base.target_models),
        min_ai_score=min(s.min_ai_score for s in all_settings),
    )


def _is_user_pro(profile: dict[str, Any]) -> bool:
    if profile.get("role") == "admin":
        return True
    if profile.get("plan") != "pro":
        return False
    exp = profile.get("pro_expires_at")
    if not exp:
        return True
    try:
        exp_dt = datetime.fromisoformat(str(exp).replace("Z", "+00:00"))
        return exp_dt > datetime.now(timezone.utc)
    except Exception:
        return False


def _car_matches_user_settings(car: dict[str, Any], s: SearchSettings, is_pro: bool) -> bool:
    landed = int(car.get("total_landed_price_usd") or car.get("price_usd") or 0)
    score = float(car.get("ai_score") or 0.0)
    year = int(car.get("year") or 0)
    mileage = int(car.get("mileage_km") or 0)

    if landed < s.min_price_usd:
        return False
    if not passes_final_budget_rule(landed, score, s.max_price_usd, s.stretch_budget_usd):
        return False
    if year < s.min_year or year > s.max_year:
        return False
    if mileage > s.max_mileage_km:
        return False

    customs_cleared = bool(car.get("customs_cleared"))
    if s.customs_filter == "cleared" and not customs_cleared:
        return False
    if s.customs_filter == "not_cleared" and customs_cleared:
        return False

    in_georgia = car.get("in_georgia", True) is not False
    if s.location_filter == "georgia" and not in_georgia:
        return False
    if s.location_filter == "abroad" and in_georgia:
        return False

    if in_georgia and s.regions and "ყველა" not in s.regions:
        loc_name = str(car.get("location_name") or car.get("location") or "")
        if not any(r in loc_name for r in s.regions):
            return False

    # Make filter
    if s.makes and "ყველა" not in s.makes:
        car_make = str(car.get("make") or "").lower()
        if not any(mk.lower() in car_make for mk in s.makes):
            return False

    # Fuel type filter
    if s.fuel_types and "ყველა" not in s.fuel_types:
        car_fuel = str(car.get("fuel_type") or "").lower()
        if not any(fl.lower() == car_fuel for fl in s.fuel_types):
            return False

    # Transmission filter
    if s.transmission_filter and s.transmission_filter != "all":
        car_trans = str(car.get("transmission") or "").lower()
        if s.transmission_filter.lower() not in car_trans:
            return False

    # Model match (Free users capped to their first 2 models)
    allowed_models = s.target_models if is_pro else s.target_models[:2]
    if allowed_models:
        car_full = f"{car.get('make', '')} {car.get('model', '')} {car.get('title', '')}".lower()
        if not any(
            m.lower() in car_full or car_full in m.lower()
            for m in allowed_models
        ):
            return False

    if is_pro and score < s.min_ai_score:
        return False
    return True


def _dispatch_multi_user_alerts(
    db: SupabaseDB,
    notifier: TelegramNotifier,
    subscribed_users: list[dict[str, Any]],
) -> int:
    """
    Send personalized Telegram alerts to all registered users:
      - PRO/Admin: instant alerts + price drops + full AI score
      - Free: 30-minute delay, max 5 alerts/day, max 2 models, no price-drop alerts
    """
    recent_cars = db.get_recent_cars(hours=24)
    if not recent_cars:
        return 0

    now = datetime.now(timezone.utc)
    sent_total = 0

    for user in subscribed_users:
        uid = str(user["id"])
        chat_id = str(user.get("telegram_chat_id") or "").strip()
        if not chat_id:
            continue

        is_pro = _is_user_pro(user)
        settings: SearchSettings = user["settings"]
        sent_today = 0 if is_pro else db.count_user_notifications_today(uid)

        for car in recent_cars:
            if not is_pro and sent_today >= 5:
                break

            is_drop = bool(car.get("price_dropped"))
            if is_drop and not is_pro:
                is_drop = False

            # Free tier: 30-minute delay after car was first discovered
            if not is_pro:
                first_seen_raw = car.get("first_seen_at")
                if first_seen_raw:
                    try:
                        seen_dt = datetime.fromisoformat(str(first_seen_raw).replace("Z", "+00:00"))
                        if (now - seen_dt).total_seconds() < 1800:
                            continue
                    except Exception:
                        pass

            if not _car_matches_user_settings(car, settings, is_pro=is_pro):
                continue

            car_id = int(car["myauto_id"])
            if db.has_user_been_notified(uid, car_id, is_price_drop=is_drop):
                continue

            if notifier.send_deal_alert(car, is_price_drop=is_drop, chat_id=chat_id, is_pro=is_pro):
                db.record_user_notification(uid, car_id, is_price_drop=is_drop)
                sent_total += 1
                sent_today += 1

    return sent_total


def main() -> None:
    parser = argparse.ArgumentParser(description="HybridRadar GE — Autonomous Hybrid Car Hunter")
    parser.add_argument("--dry-run", action="store_true", help="Run without saving to Supabase or sending Telegram alerts")
    parser.add_argument("--self-test", action="store_true", help="Run offline unit checks for customs & rules")
    args = parser.parse_args()

    if args.self_test:
        sys.exit(run_self_test())

    sys.exit(run_pipeline(dry_run=args.dry_run))


if __name__ == "__main__":
    main()
