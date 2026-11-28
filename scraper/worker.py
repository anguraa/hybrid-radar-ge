"""
HybridRadar GE — 24/7 Cloud Worker (Hugging Face Spaces / Docker Free Tier).

Runs continuously:
  - Minimal HTTP health server on port 7860 (required by Hugging Face Spaces)
  - Telegram bot command poller every 5 seconds (instant /start & /myfilters replies!)
  - MyAuto.ge scraper + AI pipeline every 120 seconds (2 minutes)
"""

from __future__ import annotations

import logging
import os
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

from db import SupabaseDB
from main import run_pipeline
from telegram_notifier import TelegramNotifier

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("hybridradar.worker")

SCAN_INTERVAL_SEC = int(os.getenv("SCAN_INTERVAL_SEC", "120"))
BOT_POLL_INTERVAL_SEC = int(os.getenv("BOT_POLL_INTERVAL_SEC", "5"))
PORT = int(os.getenv("PORT", "7860"))

state = {
    "started_at": datetime.now(timezone.utc).isoformat(),
    "last_scan_at": None,
    "scans_completed": 0,
    "last_status": "starting",
}


class HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        body = (
            f"HybridRadar GE 24/7 Worker is RUNNING\n"
            f"Started: {state['started_at']}\n"
            f"Last scan: {state['last_scan_at']}\n"
            f"Scans completed: {state['scans_completed']}\n"
            f"Status: {state['last_status']}\n"
        ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        return  # suppress noisy access logs


def telegram_bot_loop() -> None:
    db = SupabaseDB()
    notifier = TelegramNotifier()
    logger.info("Instant Telegram bot poller started (every %ds).", BOT_POLL_INTERVAL_SEC)
    while True:
        try:
            if db.is_connected and notifier.token:
                replied = notifier.process_bot_commands(db)
                if replied:
                    logger.info("Instant bot replied to %d command(s).", replied)
        except Exception as exc:
            logger.warning("Bot poller error: %s", exc)
        time.sleep(BOT_POLL_INTERVAL_SEC)


def scraper_loop() -> None:
    logger.info("24/7 MyAuto scraper loop started (every %ds).", SCAN_INTERVAL_SEC)
    while True:
        try:
            state["last_status"] = "scanning"
            code = run_pipeline(dry_run=False)
            state["scans_completed"] += 1
            state["last_scan_at"] = datetime.now(timezone.utc).isoformat()
            state["last_status"] = "ok" if code == 0 else f"error (code={code})"
        except Exception as exc:
            logger.exception("Scraper loop crashed: %s", exc)
            state["last_status"] = f"crash: {exc}"
        time.sleep(SCAN_INTERVAL_SEC)


def main() -> None:
    threading.Thread(target=telegram_bot_loop, daemon=True).start()
    threading.Thread(target=scraper_loop, daemon=True).start()

    server = HTTPServer(("0.0.0.0", PORT), HealthHandler)
    logger.info("Health server listening on 0.0.0.0:%d", PORT)
    server.serve_forever()


if __name__ == "__main__":
    main()
