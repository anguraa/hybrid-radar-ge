"""
HybridRadar GE — Main Autonomous Scraper & AI Hunter Pipeline.

Usage:
    python main.py                  # Full production run
    python main.py --dry-run        # Scrape & analyze without writing DB or sending Telegram
    python main.py --self-test      # Run offline verification of config & customs calculator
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
    MIN_AI_SCORE_TO_NOTIFY,
    MIN_AI_SCORE_TO_SAVE,
    STRETCH_BUDGET_USD,
    STRETCH_MIN_AI_SCORE,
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


def passes_final_budget_rule(total_landed_usd: int, ai_score: float) -> bool:
    """
    Strict Buyer Budget Rule:
      - <= $11,000: always allowed (subject to min save score)
      - $11,001 to $11,500: allowed ONLY if ai_score >= 8.5
      - > $11,500: always rejected
    """
    if total_landed_usd <= MAX_BUDGET_USD:
        return True
    if total_landed_usd <= STRETCH_BUDGET_USD and ai_score >= STRETCH_MIN_AI_SCORE:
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
        "location": car.location,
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
    """Offline smoke test for customs calculator & budget rules."""
    logger.info("Running HybridRadar GE offline self-test...")

    # Test 1: 2021 Corolla Hybrid (1800cc, age <= 6 -> 60% hybrid excise discount)
    est_young = estimate_customs(year=2021, engine_volume_cc=1800, is_hybrid=True, current_year=2026)
    assert est_young.hybrid_discount_applied is True
    assert 300 <= est_young.total_usd <= 1200, f"Unexpected customs: {est_young}"

    # Test 2: 2016 Camry Hybrid (2500cc, age 10 -> no hybrid discount)
    est_older = estimate_customs(year=2016, engine_volume_cc=2500, is_hybrid=True, current_year=2026)
    assert est_older.hybrid_discount_applied is False
    assert 900 <= est_older.total_usd <= 2200, f"Unexpected customs: {est_older}"

    # Test 3: Stretch budget rule
    assert passes_final_budget_rule(10_800, 7.2) is True
    assert passes_final_budget_rule(11_400, 8.4) is False
    assert passes_final_budget_rule(11_400, 8.6) is True
    assert passes_final_budget_rule(11_600, 9.8) is False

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

    new_saved = 0
    price_drops_found = 0
    alerts_sent = 0
    ai_calls = 0

    try:
        candidates, total_scanned = client.scrape_all_targets()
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

    # Prioritize lowest landed price first when capping AI calls per run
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
            logger.info("Reached MAX_AI_ANALYSES_PER_RUN (%d) — deferring remaining cars to next run.", MAX_AI_ANALYSES_PER_RUN)
            break

        ai_calls += 1
        ai_result = analyzer.analyze(car)

        if not passes_final_budget_rule(car.total_landed_price_usd, ai_result.score):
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
                "[DRY RUN] Would save #%d | %s | Landed $%d | Score %.1f (%s)",
                car.myauto_id,
                car.title,
                car.total_landed_price_usd,
                ai_result.score,
                ai_result.verdict,
            )
            new_saved += 1
            continue

        if db.is_connected:
            saved = db.upsert_car(record)
            if saved:
                new_saved += 1
        else:
            new_saved += 1

        should_notify = is_price_drop or (
            ai_result.score >= MIN_AI_SCORE_TO_NOTIFY
            and not (existing and existing.get("notified_telegram"))
        )
        if should_notify and notifier.is_configured:
            if notifier.send_deal_alert(record, is_price_drop=is_price_drop):
                alerts_sent += 1
                db.mark_notified(car.myauto_id)

    if not effective_dry_run:
        db.record_scrape_run(
            started_at=started_at,
            total_scanned=total_scanned,
            candidates_filtered=len(candidates),
            new_saved=new_saved,
            price_drops_found=price_drops_found,
            alerts_sent=alerts_sent,
            status="success",
        )

    logger.info(
        "Pipeline finished: scanned=%d, candidates=%d, saved=%d, price_drops=%d, telegram_alerts=%d",
        total_scanned,
        len(candidates),
        new_saved,
        price_drops_found,
        alerts_sent,
    )
    return 0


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
