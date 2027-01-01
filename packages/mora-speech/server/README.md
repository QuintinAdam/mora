# `mora-speech` Server (FastAPI + `uv`)

Containerized **Python 3.12 / FastAPI** sidecar implementing [`spec/speech-v1.openapi.yaml`](../../../spec/speech-v1.openapi.yaml) for Japanese tokenization, furigana spans, Bring-Your-Own (BYO) pitch-accent SVG contours, and cached TTS synthesis.

- **PyPI:** `mora-speech`
- **Container Image:** `ghcr.io/quintinadam/mora-speech`
- **Clean-room rule:** Zero licensed corpora and zero bundled neural voice weights.

## Quickstart (Docker Compose)

```bash
# Default: Sudachi NLP + deterministic contoured mock WAV TTS (zero external models)
docker compose up --build

# Attach optional local VOICEVOX engine
docker compose --profile voicevox up

# Attach optional local AivisSpeech engine
docker compose --profile aivisspeech up
```

## Quickstart (`uv` Local Dev)

```bash
uv sync --frozen --extra dev
uv run uvicorn mora_speech.main:app --host 127.0.0.1 --port 8000 --reload
```

Optional NLP extras:

```bash
uv sync --extra sudachi     # SudachiPy + sudachidict-core (default Docker image)
uv sync --extra ginza       # spaCy + ja-ginza bunsetsu grouping hook
uv sync --extra openjtalk   # pyopenjtalk-plus frontend hook
```

## Environment Variables

| Variable | Default (Python / Docker) | Description |
| --- | --- | --- |
| `MORA_NLP_ENGINE` | `sudachi` if installed else `mock` / `sudachi` | Default tokenizer: `sudachi`, `ginza`, `pyopenjtalk`, or `mock` |
| `MORA_TTS_ENGINE` | `mock` / `mock` | Default TTS backend: `mock`, `voicevox`, or `aivisspeech` |
| `MORA_TTS_CACHE_DIR` | *(unset / disabled)* / `/var/cache/mora/tts` | Directory for SHA-256 content-addressed `.wav` cache |
| `MORA_ACCENT_DICT_PATH` | *(unset)* | Direct path to a user-supplied UTF-8 TSV or CSV pitch-accent file (used by the Python server) |
| `MORA_ACCENT_DICT_DIR` | `./mora-data` *(Docker Compose)* | Host directory mounted read-only to `/data` |
| `MORA_ACCENT_DICT_FILE` | *(unset / Docker Compose)* | Filename inside `MORA_ACCENT_DICT_DIR`, mapped to `MORA_ACCENT_DICT_PATH=/data/<file>` |
| `MORA_VOICEVOX_URL` | `http://localhost:50021` / `http://voicevox:50021` | Local VOICEVOX Engine URL |
| `MORA_AIVISSPEECH_URL` | `http://localhost:10101` / `http://aivisspeech:10101` | Local AivisSpeech Engine URL |
| `MORA_CORS_ORIGINS` | *(empty / disabled)* | Comma-separated allowed CORS origins (exposes `X-Mora-Cache`, `X-Mora-Engine`, `X-Mora-Cache-Key`) |

Docker Compose binds published sidecar ports to `127.0.0.1` by default so the server is only reachable locally.

## BYO Pitch-Accent Dictionary Format

`MORA_ACCENT_DICT_PATH` accepts UTF-8 TSV or CSV files with either:

- **2 columns:** `reading\taccent_nucleus` (e.g., `さくら\t0`)
- **3 columns:** `surface\treading\taccent_nucleus` (e.g., `箸\tはし\t1`)
- **Alternate nuclei:** comma-separated integers (e.g., `1,0`) are preserved as `alts`.

Surface+reading lookups take precedence over reading-only lookups. Malformed lines emit structured warnings counted in `GET /health` without failing startup.

## Example Requests

```bash
curl -s http://localhost:8000/health | jq .

curl -s -X POST http://localhost:8000/v1/tokenize \
  -H 'Content-Type: application/json' \
  -d '{"text":"箸で食べる","engine":"mock","include_ruby_html":true}' | jq .

curl -s -X POST http://localhost:8000/v1/pitch/contour \
  -H 'Content-Type: application/json' \
  -d '{"surface":"箸","reading":"はし","accent":1,"particle":"が","theme":"light"}' | jq .

curl -s -X POST http://localhost:8000/v1/tts \
  -H 'Content-Type: application/json' \
  -d '{"text":"おはよう","engine":"mock","pitch_accent":0,"normalize":false}' \
  --output ohayou.wav -D -
```

Response headers on `POST /v1/tts` include `x-mora-cache` (`hit` / `miss`), `x-mora-engine`, and `x-mora-cache-key`.

## Tests & Lint

```bash
uv run ruff check .
uv run pytest
```

## License

MIT — see the repository `LICENSE` file.
