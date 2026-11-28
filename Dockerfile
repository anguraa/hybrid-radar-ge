FROM python:3.11-slim

WORKDIR /app

# Install Python scraper dependencies
COPY scraper/requirements.txt ./scraper/requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r scraper/requirements.txt

# Copy scraper source
COPY scraper/ ./scraper/

WORKDIR /app/scraper
ENV PYTHONUNBUFFERED=1
ENV PORT=7860
ENV SCAN_INTERVAL_SEC=120
ENV BOT_POLL_INTERVAL_SEC=5

EXPOSE 7860

CMD ["python", "worker.py"]
