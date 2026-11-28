"""
Supabase PostgreSQL Repository for HybridRadar GE.

Handles deduplication, price-drop detection, upserting curated deals,
tracking Telegram notifications, and recording scrape run metrics.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from config import SUPABASE_SERVICE_KEY, SUPABASE_URL

logger = logging.getLogger("hybridradar.db")


class SupabaseDB:
    def __init__(self) -> None:
        self.client = None
        if SUPABASE_URL and SUPABASE_SERVICE_KEY:
            from supabase import create_client

            self.client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
        else:
            logger.warning("Supabase credentials missing — running without database persistence.")

    @property
    def is_connected(self) -> bool:
        return self.client is not None

    def get_existing_car(self, myauto_id: int) -> dict[str, Any] | None:
        if not self.client:
            return None
        try:
            resp = (
                self.client.table("cars")
                .select("myauto_id, price_usd, total_landed_price_usd, ai_score, notified_telegram, is_ignored")
                .eq("myauto_id", myauto_id)
                .limit(1)
                .execute()
            )
            return resp.data[0] if resp.data else None
        except Exception as exc:
            logger.error("Failed to fetch existing car #%d: %s", myauto_id, exc)
            return None

    def touch_last_seen(self, myauto_id: int) -> None:
        if not self.client:
            return
        try:
            self.client.table("cars").update(
                {"last_seen_at": datetime.now(timezone.utc).isoformat()}
            ).eq("myauto_id", myauto_id).execute()
        except Exception as exc:
            logger.warning("Failed to update last_seen_at for #%d: %s", myauto_id, exc)

    def upsert_car(self, record: dict[str, Any]) -> bool:
        if not self.client:
            return False
        try:
            self.client.table("cars").upsert(record, on_conflict="myauto_id").execute()
            return True
        except Exception as exc:
            logger.error("Failed to upsert car #%s: %s", record.get("myauto_id"), exc)
            return False

    def mark_notified(self, myauto_id: int) -> None:
        if not self.client:
            return
        try:
            self.client.table("cars").update({"notified_telegram": True}).eq(
                "myauto_id", myauto_id
            ).execute()
        except Exception as exc:
            logger.warning("Failed to mark notified for #%d: %s", myauto_id, exc)

    def record_scrape_run(
        self,
        started_at: datetime,
        total_scanned: int,
        candidates_filtered: int,
        new_saved: int,
        price_drops_found: int,
        alerts_sent: int,
        status: str = "success",
        error_message: str | None = None,
    ) -> None:
        if not self.client:
            return
        try:
            self.client.table("scrape_runs").insert(
                {
                    "started_at": started_at.isoformat(),
                    "finished_at": datetime.now(timezone.utc).isoformat(),
                    "total_scanned": total_scanned,
                    "candidates_filtered": candidates_filtered,
                    "new_saved": new_saved,
                    "price_drops_found": price_drops_found,
                    "alerts_sent": alerts_sent,
                    "status": status,
                    "error_message": error_message,
                }
            ).execute()
        except Exception as exc:
            logger.warning("Failed to record scrape run: %s", exc)
