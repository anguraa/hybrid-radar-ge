"""
Telegram Bot Notifier for HybridRadar GE.

Sends rich photo alerts in Georgian with AI score, total landed price
(including customs), price-drop badges, pros/red flags, and inline URL buttons.
"""

from __future__ import annotations

import html
import logging
from typing import Any

import requests

from config import DASHBOARD_URL, REQUEST_TIMEOUT_SEC, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID

logger = logging.getLogger("hybridradar.telegram")

VERDICT_LABELS_KA: dict[str, str] = {
    "MUST_BUY": "🔥 აუცილებლად სანახავი",
    "GOOD_DEAL": "✅ კარგი შეთავაზება",
    "FAIR": "⚖️ საშუალო შეთავაზება",
    "AVOID": "⚠️ სარისკო",
}


class TelegramNotifier:
    def __init__(self) -> None:
        self.token = TELEGRAM_BOT_TOKEN
        self.chat_id = TELEGRAM_CHAT_ID

    @property
    def is_configured(self) -> bool:
        return bool(self.token and self.chat_id)

    def send_deal_alert(
        self,
        car: dict[str, Any],
        is_price_drop: bool = False,
        chat_id: str | None = None,
        is_pro: bool = True,
    ) -> bool:
        target_chat = (chat_id or self.chat_id or "").strip()
        if not self.token or not target_chat:
            logger.info("Telegram not configured — skipping alert for #%s", car.get("myauto_id"))
            return False

        caption = self._format_caption(car, is_price_drop=is_price_drop, is_pro=is_pro)
        reply_markup = self._build_buttons(car)
        image_url = car.get("image_url")

        if image_url:
            ok = self._post_telegram(
                "sendPhoto",
                {
                    "chat_id": target_chat,
                    "photo": image_url,
                    "caption": caption[:1024],
                    "parse_mode": "HTML",
                    "reply_markup": reply_markup,
                },
            )
            if ok:
                return True

        return self._post_telegram(
            "sendMessage",
            {
                "chat_id": target_chat,
                "text": caption[:4096],
                "parse_mode": "HTML",
                "disable_web_page_preview": False,
                "reply_markup": reply_markup,
            },
        )

    def process_bot_commands(self, db: Any) -> int:
        """
        Zero-server interactive Telegram bot replies!
        Polls pending /start, /myfilters, /id, /help messages and replies with the
        user's Chat ID and current active search settings.
        """
        if not self.token:
            return 0

        url = f"https://api.telegram.org/bot{self.token}/getUpdates"
        try:
            resp = requests.get(url, params={"timeout": 1, "limit": 30}, timeout=REQUEST_TIMEOUT_SEC)
            if resp.status_code != 200 or not resp.json().get("ok"):
                return 0
            updates = resp.json().get("result") or []
        except Exception as exc:
            logger.debug("getUpdates skipped: %s", exc)
            return 0

        if not updates:
            return 0

        replied = 0
        max_update_id = 0
        for upd in updates:
            max_update_id = max(max_update_id, int(upd.get("update_id") or 0))
            msg = upd.get("message") or {}
            raw_text = str(msg.get("text") or "").strip()
            text = raw_text.lower()
            chat = msg.get("chat") or {}
            cid = str(chat.get("id") or "").strip()
            if not cid or not text.startswith("/"):
                continue

            # Support 1-click deep link from website: /start <user_id>
            just_linked = False
            parts = raw_text.split(maxsplit=1)
            if parts[0].lower().startswith("/start") and len(parts) == 2 and db:
                candidate_uid = parts[1].strip()
                if len(candidate_uid) >= 30 and "-" in candidate_uid:
                    linked_profile = db.link_telegram_by_user_id(candidate_uid, cid)
                    if linked_profile:
                        just_linked = True

            profile = db.get_profile_by_chat_id(cid) if db else None
            if profile:
                s = profile["settings"]
                is_pro = profile.get("role") == "admin" or profile.get("plan") == "pro"
                plan_badge = "👑 PRO (მყისიერი)" if is_pro else "🆓 უფასო (30 წთ დაყოვნებით)"
                models_str = ", ".join(s.target_models[:7])
                regions_str = ", ".join(s.regions)
                headline = (
                    "✅ <b>Telegram წარმატებით მიება თქვენს ანგარიშს!</b>\n\n"
                    if just_linked
                    else "👋 <b>HybridRadar GE — თქვენი პარამეტრები</b>\n\n"
                )
                reply_text = (
                    f"{headline}"
                    f"📦 პაკეტი: <b>{plan_badge}</b>\n"
                    f"🆔 თქვენი Chat ID: <code>{cid}</code>\n\n"
                    f"💵 ბიუჯეტი: <b>${s.min_price_usd:,} – ${s.max_price_usd:,}</b> (Stretch: ${s.stretch_budget_usd:,})\n"
                    f"📅 წელი: <b>{s.min_year} – {s.max_year}</b>\n"
                    f"🛣 მაქს. გარბენი: <b>{s.max_mileage_km:,} კმ</b>\n"
                    f"📍 რეგიონი: <b>{html.escape(regions_str)}</b>\n"
                    f"🚗 მოდელები: <b>{html.escape(models_str)}</b>\n"
                    f"⭐ მინ. AI ქულა: <b>{s.min_ai_score:.1f}/10</b>\n\n"
                    f"⚙️ ფილტრების შესაცვლელად გახსენით საიტი და დააჭირეთ „⚙️ ძებნის პარამეტრები“."
                )
            else:
                reply_text = (
                    f"👋 <b>მოგესალმებით HybridRadar GE ბოტში!</b>\n\n"
                    f"🔗 1-კლიკით მისაბმელად გახსენით საიტი, გაიარეთ უფასო რეგისტრაცია და დააჭირეთ:\n"
                    f"<b>⚙️ ძებნის პარამეტრები → 🔗 მიაბი Telegram</b>\n\n"
                    f"🆔 (ან ჩასვით თქვენი Chat ID ხელით: <code>{cid}</code>)"
                )

            buttons = (
                {"inline_keyboard": [[{"text": "🌐 გახსენი HybridRadar GE", "url": DASHBOARD_URL}]]}
                if DASHBOARD_URL
                else None
            )
            payload: dict[str, Any] = {
                "chat_id": cid,
                "text": reply_text,
                "parse_mode": "HTML",
            }
            if buttons:
                payload["reply_markup"] = buttons

            if self._post_telegram("sendMessage", payload):
                replied += 1

        # Acknowledge processed updates so we don't reply twice
        if max_update_id > 0:
            try:
                requests.get(url, params={"offset": max_update_id + 1, "timeout": 0}, timeout=10)
            except Exception:
                pass

        return replied

    def _post_telegram(self, method: str, payload: dict[str, Any]) -> bool:
        url = f"https://api.telegram.org/bot{self.token}/{method}"
        try:
            resp = requests.post(url, json=payload, timeout=REQUEST_TIMEOUT_SEC)
            if resp.status_code == 200 and resp.json().get("ok"):
                return True
            logger.warning("Telegram %s failed (%s): %s", method, resp.status_code, resp.text[:300])
            return False
        except Exception as exc:
            logger.error("Telegram %s error: %s", method, exc)
            return False

    @staticmethod
    def _build_buttons(car: dict[str, Any]) -> dict[str, Any]:
        row: list[dict[str, str]] = [
            {"text": "🔗 ნახე MyAuto.ge-ზე", "url": car["url"]},
        ]
        if DASHBOARD_URL:
            row.append({"text": "📊 HybridRadar პანელი", "url": DASHBOARD_URL})
        return {"inline_keyboard": [row]}

    @staticmethod
    def _format_caption(car: dict[str, Any], is_price_drop: bool, is_pro: bool = True) -> str:
        title = html.escape(str(car.get("title", "")))
        score = float(car.get("ai_score") or 0.0)
        verdict = VERDICT_LABELS_KA.get(str(car.get("ai_verdict", "FAIR")), "⚖️ შეფასებული")

        price_usd = int(car.get("price_usd") or 0)
        prev_price = car.get("previous_price_usd")
        landed = int(car.get("total_landed_price_usd") or price_usd)
        est_customs = int(car.get("estimated_customs_usd") or 0)
        customs_cleared = bool(car.get("customs_cleared"))

        if is_price_drop and prev_price:
            diff = int(prev_price) - price_usd
            header = f"📉 <b>ფასი დაეცა -${diff:,}-ით!</b>\n"
            price_line = f"💵 ფასი: <s>${int(prev_price):,}</s> → <b>${price_usd:,}</b>"
        else:
            header = "🚨 <b>ახალი ჰიბრიდის შეთავაზება!</b>\n"
            price_line = f"💵 ფასი: <b>${price_usd:,}</b>"

        if customs_cleared:
            customs_line = "✅ განბაჟებული — სრული ფასი: <b>${:,}</b>".format(landed)
        else:
            customs_line = f"🛃 განუბაჟებელი (+~${est_customs:,}) → სრული: <b>${landed:,}</b>"

        mileage = int(car.get("mileage_km") or 0)
        engine_l = int(car.get("engine_volume_cc") or 1800) / 1000.0
        location_name = html.escape(
            str(car.get("location_name") or car.get("location") or "საქართველო")
        )
        in_georgia = car.get("in_georgia", True)
        loc_icon = "📍" if in_georgia else "🚢"
        vin = car.get("vin")
        vin_line = f"\n🔑 VIN: <code>{html.escape(str(vin))}</code>" if (vin and is_pro) else ""

        if not is_pro:
            return (
                f"{header}"
                f"🚘 <b>{title}</b>\n\n"
                f"{price_line}\n"
                f"{customs_line}\n"
                f"🛣 გარბენი: <b>{mileage:,} კმ</b> | ⚙️ {engine_l:.1f}L {html.escape(str(car.get('fuel_type', 'Hybrid')))}\n"
                f"{loc_icon} {location_name}\n\n"
                f"🔒 <i>AI ექსპერტის შეფასება, წითელი ალმები და მყისიერი შეტყობინება (30 წთ დაყოვნების გარეშე) ხელმისაწვდომია <b>PRO</b>-ზე (9.99 ₾/თვე).</i>"
            )

        summary = html.escape(str(car.get("ai_summary_ka") or ""))
        pros = car.get("ai_pros_ka") or []
        red_flags = car.get("ai_red_flags_ka") or []

        pros_block = ""
        if pros:
            pros_items = "\n".join(f"  • {html.escape(str(p))}" for p in pros[:3])
            pros_block = f"\n\n✨ <b>პლუსები:</b>\n{pros_items}"

        flags_block = ""
        if red_flags:
            flags_items = "\n".join(f"  • {html.escape(str(f))}" for f in red_flags[:2])
            flags_block = f"\n\n⚠️ <b>ყურადღება:</b>\n{flags_items}"

        return (
            f"{header}"
            f"🚘 <b>{title}</b>\n"
            f"⭐ AI ქულა: <b>{score:.1f}/10</b> ({verdict})\n\n"
            f"{price_line}\n"
            f"{customs_line}\n"
            f"🛣 გარბენი: <b>{mileage:,} კმ</b> | ⚙️ {engine_l:.1f}L {html.escape(str(car.get('fuel_type', 'Hybrid')))}\n"
            f"{loc_icon} {location_name}{vin_line}\n\n"
            f"🤖 <i>{summary}</i>"
            f"{pros_block}"
            f"{flags_block}"
        )
