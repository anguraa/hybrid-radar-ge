"""
Supabase PostgreSQL Repository for HybridRadar GE.

Handles dynamic search_settings fetching, deduplication, price-drop detection,
resilient upserting of curated deals, tracking Telegram notifications, and
recording scrape run metrics.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

from config import SUPABASE_SERVICE_KEY, SUPABASE_URL, SearchSettings

logger = logging.getLogger("hybridradar.db")

OPTIONAL_NEW_COLUMNS = ("location_name", "in_georgia", "status")


class SupabaseDB:
    def __init__(self) -> None:
        self.client = None
        if SUPABASE_URL and SUPABASE_SERVICE_KEY:
            from supabase import create_client

            self.client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
            logger.info("Connected to Supabase (%s).", SUPABASE_URL)
        else:
            logger.warning("Supabase credentials missing — running without database persistence.")

    @property
    def is_connected(self) -> bool:
        return self.client is not None

    def health_check(self) -> tuple[bool, str]:
        """Verify Supabase connection and read access to public.cars."""
        if not self.client:
            return (
                False,
                "SUPABASE_URL or SUPABASE_SERVICE_KEY is empty in GitHub Secrets / .env",
            )
        try:
            self.client.table("cars").select("myauto_id").limit(1).execute()
            return True, "OK"
        except Exception as exc:
            return False, str(exc)

    def get_search_settings(self) -> SearchSettings:
        """Fetch dynamic search settings (row id=1) from Supabase, or fall back to defaults."""
        if not self.client:
            return SearchSettings()
        try:
            resp = (
                self.client.table("search_settings")
                .select("*")
                .eq("id", 1)
                .limit(1)
                .execute()
            )
            if resp.data:
                settings = SearchSettings.from_db_row(resp.data[0])
                logger.info(
                    "Loaded dynamic search_settings from Supabase: $%d-$%d (stretch $%d), %d-%d, <=%dkm, customs=%s, loc=%s, regions=%s, min_ai=%.1f",
                    settings.min_price_usd,
                    settings.max_price_usd,
                    settings.stretch_budget_usd,
                    settings.min_year,
                    settings.max_year,
                    settings.max_mileage_km,
                    settings.customs_filter,
                    settings.location_filter,
                    settings.regions,
                    settings.min_ai_score,
                )
                return settings
            logger.info("search_settings row id=1 not found — using config.py defaults.")
        except Exception as exc:
            logger.warning("Could not load search_settings from Supabase (%s) — using config.py defaults.", exc)
        return SearchSettings()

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
            resp = self.client.table("cars").upsert(record, on_conflict="myauto_id").execute()
            if resp.data:
                logger.info("Saved car #%s (%s) to Supabase.", record.get("myauto_id"), record.get("title"))
                return True
            logger.warning("Upsert returned empty data for car #%s.", record.get("myauto_id"))
            return True
        except Exception as exc:
            err_str = str(exc)
            # If user hasn't run update_schema.sql yet, retry without newly added columns
            if any(col in err_str for col in OPTIONAL_NEW_COLUMNS):
                logger.warning(
                    "Upsert failed due to unmigrated column (%s) — retrying without new columns.",
                    err_str,
                )
                fallback_record = {k: v for k, v in record.items() if k not in OPTIONAL_NEW_COLUMNS}
                try:
                    self.client.table("cars").upsert(fallback_record, on_conflict="myauto_id").execute()
                    logger.info("Saved car #%s to Supabase (legacy schema fallback).", record.get("myauto_id"))
                    return True
                except Exception as retry_exc:
                    logger.error(
                        "CRITICAL: Fallback upsert ALSO failed for car #%s: %s",
                        record.get("myauto_id"),
                        retry_exc,
                    )
                    return False
            logger.error("CRITICAL: Failed to upsert car #%s into Supabase: %s", record.get("myauto_id"), exc)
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

    # =========================================================================
    # MULTI-USER SAAS HELPERS (Profiles, Personal Filters, Free/PRO Delivery)
    # =========================================================================

    def get_subscribed_users(self) -> list[dict[str, Any]]:
        """Return all users with telegram_chat_id + telegram_enabled=True, joined with their personal settings."""
        if not self.client:
            return []
        try:
            prof_resp = (
                self.client.table("profiles")
                .select("id, email, full_name, role, plan, pro_expires_at, telegram_chat_id, telegram_enabled")
                .eq("telegram_enabled", True)
                .not_.is_("telegram_chat_id", "null")
                .execute()
            )
            profiles = [p for p in (prof_resp.data or []) if str(p.get("telegram_chat_id") or "").strip()]
            if not profiles:
                return []

            settings_resp = self.client.table("user_search_settings").select("*").execute()
            settings_by_uid = {row["user_id"]: row for row in (settings_resp.data or [])}

            result: list[dict[str, Any]] = []
            for p in profiles:
                s_row = settings_by_uid.get(p["id"])
                p["settings"] = SearchSettings.from_db_row(s_row) if s_row else SearchSettings()
                result.append(p)
            return result
        except Exception as exc:
            # Table may not exist yet before saas_upgrade.sql is run
            logger.debug("Multi-user profiles not available yet: %s", exc)
            return []

    def link_telegram_by_user_id(self, user_id: str, chat_id: str) -> dict[str, Any] | None:
        """Link a user's Telegram chat_id automatically via /start <user_id> deep link."""
        if not self.client:
            return None
        try:
            resp = (
                self.client.table("profiles")
                .update(
                    {
                        "telegram_chat_id": str(chat_id),
                        "telegram_enabled": True,
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    }
                )
                .eq("id", user_id)
                .execute()
            )
            if resp.data:
                logger.info("Auto-linked Telegram chat_id=%s to user_id=%s", chat_id, user_id)
                return self.get_profile_by_chat_id(str(chat_id))
            return None
        except Exception as exc:
            logger.warning("Failed to auto-link Telegram for user %s: %s", user_id, exc)
            return None

    def get_profile_by_chat_id(self, chat_id: str) -> dict[str, Any] | None:
        if not self.client:
            return None
        try:
            resp = (
                self.client.table("profiles")
                .select("id, email, full_name, role, plan, pro_expires_at, telegram_chat_id, telegram_enabled")
                .eq("telegram_chat_id", str(chat_id))
                .limit(1)
                .execute()
            )
            if not resp.data:
                return None
            profile = resp.data[0]
            s_resp = (
                self.client.table("user_search_settings")
                .select("*")
                .eq("user_id", profile["id"])
                .limit(1)
                .execute()
            )
            profile["settings"] = (
                SearchSettings.from_db_row(s_resp.data[0]) if s_resp.data else SearchSettings()
            )
            return profile
        except Exception:
            return None

    def get_recent_cars(self, hours: int = 24) -> list[dict[str, Any]]:
        """Fetch cars seen in the last N hours for multi-user matching (including 30-min delayed Free alerts)."""
        if not self.client:
            return []
        try:
            cutoff = datetime.fromtimestamp(
                datetime.now(timezone.utc).timestamp() - hours * 3600, tz=timezone.utc
            ).isoformat()
            resp = (
                self.client.table("cars")
                .select("*")
                .gte("first_seen_at", cutoff)
                .order("ai_score", desc=True)
                .limit(120)
                .execute()
            )
            return resp.data or []
        except Exception as exc:
            logger.warning("Failed to fetch recent cars: %s", exc)
            return []

    def has_user_been_notified(self, user_id: str, myauto_id: int, is_price_drop: bool = False) -> bool:
        if not self.client:
            return False
        try:
            resp = (
                self.client.table("user_notifications")
                .select("id")
                .eq("user_id", user_id)
                .eq("myauto_id", myauto_id)
                .eq("is_price_drop", is_price_drop)
                .limit(1)
                .execute()
            )
            return bool(resp.data)
        except Exception:
            return False

    def count_user_notifications_today(self, user_id: str) -> int:
        if not self.client:
            return 0
        try:
            since = datetime.fromtimestamp(
                datetime.now(timezone.utc).timestamp() - 24 * 3600, tz=timezone.utc
            ).isoformat()
            resp = (
                self.client.table("user_notifications")
                .select("id", count="exact")
                .eq("user_id", user_id)
                .gte("sent_at", since)
                .execute()
            )
            return int(resp.count or len(resp.data or []))
        except Exception:
            return 0

    def record_user_notification(self, user_id: str, myauto_id: int, is_price_drop: bool = False) -> None:
        if not self.client:
            return
        try:
            self.client.table("user_notifications").upsert(
                {
                    "user_id": user_id,
                    "myauto_id": myauto_id,
                    "is_price_drop": is_price_drop,
                    "sent_at": datetime.now(timezone.utc).isoformat(),
                },
                on_conflict="user_id,myauto_id,is_price_drop",
            ).execute()
        except Exception as exc:
            logger.warning("Failed to record user notification: %s", exc)
