# Running Mora Speech Locally and BYO Accent Dictionaries

`mora-speech` is a containerized **Python 3.12 / FastAPI** sidecar (`ghcr.io/quintinadam/mora-speech`) implementing the OpenAPI 3.1 contract at `spec/speech-v1.openapi.yaml`.

## 1. Running with Docker Compose

From `packages/mora-speech/server/`:

```bash
# Default: Sudachi NLP + pure-Python contoured mock WAV TTS (zero external models)
docker compose up --build

# Attach local VOICEVOX Engine (port 50021)
docker compose --profile voicevox up

# Attach local AivisSpeech Engine (port 10101)
docker compose --profile aivisspeech up
```

The container runs as a non-root user (`uid 1001`) and includes `ffmpeg` solely for optional `-16 LUFS` loudness normalization when `"normalize": true` is sent to `POST /v1/tts`.

## 2. Running Locally with `uv`

```bash
cd packages/mora-speech/server
uv sync --frozen --extra dev
MORA_NLP_ENGINE=mock MORA_TTS_ENGINE=mock \
  uv run uvicorn mora_speech.main:app --host 127.0.0.1 --port 8000 --reload
```

Optional extras:

- `uv sync --extra sudachi` — SudachiPy + `sudachidict-core` (default Docker build)
- `uv sync --extra ginza` — spaCy + `ja-ginza` bunsetsu grouping hook
- `uv sync --extra openjtalk` — `pyopenjtalk-plus` frontend hook

> **Python vs Docker defaults:** Running Python directly defaults to `MORA_NLP_ENGINE=mock` (unless `sudachipy` is installed) and no disk cache (`MORA_TTS_CACHE_DIR` unset). The Docker image defaults to `MORA_NLP_ENGINE=sudachi` and `MORA_TTS_CACHE_DIR=/var/cache/mora/tts` (`MORA_TTS_ENGINE=mock` in both).

## 3. Bring-Your-Own (BYO) Pitch-Accent Dictionaries

**Strict clean-room policy:** Mora never bundles `kanjium_accents.txt`, JMdict, or any proprietary pitch-accent dataset in git, Docker images, RubyGems, npm tarballs, or PyPI wheels.

Point `MORA_ACCENT_DICT_PATH` to any UTF-8 TSV or CSV file you have licensed or authored:

- **2-column format:** `reading<TAB>accent_nucleus`
  ```tsv
  さくら	0
  あめ	1
  ```
- **3-column format:** `surface<TAB>reading<TAB>accent_nucleus`
  ```tsv
  箸	はし	1
  橋	はし	2
  端	はし	0
  ```
- **Alternate nuclei:** comma-separated integers (e.g., `1,0`) are preserved in the response's `alts` array.

Mount your file read-only in Docker Compose using `MORA_ACCENT_DICT_DIR` and `MORA_ACCENT_DICT_FILE`:

```bash
MORA_ACCENT_DICT_DIR=/path/to/dict_dir MORA_ACCENT_DICT_FILE=my-accents.tsv docker compose up
```

Or mount it directly when setting `MORA_ACCENT_DICT_PATH` on a custom container/override:

```yaml
services:
  mora-speech:
    volumes:
      - ./my-accents.tsv:/data/accents.tsv:ro
    environment:
      MORA_ACCENT_DICT_PATH: /data/accents.tsv
```

When resolving `/v1/pitch/contour`, `(surface, reading)` matches take precedence over `reading`-only entries, and an explicit caller-supplied `accent` integer overrides dictionary lookup. Malformed lines emit structured warnings visible in `GET /health` without blocking startup.

## 4. Accessible SVG Pitch-Accent Diagrams

`POST /v1/pitch/contour` returns inline SVG featuring:

- Filled mora nodes connected by a continuous contour stroke.
- Hollow dashed trailing particle node (e.g., `が`) to disambiguate *heiban* (`0`) from *odaka* (`N`).
- Shu Vermilion downstep highlight marking the drop from accent nucleus `k` to `k+1`.
- `role="img"`, `<title>`, and `<desc>` ARIA labels for screen readers.
- `theme: "light"` (Washi) or `theme: "dark"` (Sumi).

## 5. Content-Addressed TTS Caching & External Voice Terms

`POST /v1/tts` caches synthesized WAV files using a SHA-256 key derived from `(version, engine, speaker, pitch_accent, normalize, text)` under `MORA_TTS_CACHE_DIR` (unset/no disk cache when running Python directly; `/var/cache/mora/tts` in Docker), returning response headers:

- `x-mora-cache`: `hit` or `miss`
- `x-mora-engine`: active TTS backend
- `x-mora-cache-key`: SHA-256 hex digest

When using optional external engines (`voicevox`, `aivisspeech`), comply with each engine's and voice model's terms of use and preserve required speaker credits (e.g., `VOICEVOX:<speaker>`).
