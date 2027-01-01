# SPDX-License-Identifier: MIT
# Multi-stage build for the mora-speech FastAPI sidecar using uv.

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS builder

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/opt/venv

WORKDIR /app

COPY pyproject.toml ./
COPY src ./src

RUN uv venv /opt/venv \
    && uv pip install --python /opt/venv/bin/python ".[sudachi]"

FROM python:3.12-slim-bookworm AS runtime

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    MORA_NLP_ENGINE=sudachi \
    MORA_TTS_ENGINE=mock \
    MORA_TTS_CACHE_DIR=/var/cache/mora/tts

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 mora \
    && useradd --system --uid 1001 --gid mora --home /nonexistent mora \
    && mkdir -p /var/cache/mora/tts /data \
    && chown -R mora:mora /var/cache/mora /data

WORKDIR /app

COPY --from=builder /opt/venv /opt/venv
COPY src ./src

USER mora

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)" || exit 1

CMD ["uvicorn", "mora_speech.main:app", "--host", "0.0.0.0", "--port", "8000"]
