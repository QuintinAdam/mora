# `mora-speech`

<p>
  <img src="../../docs/assets/badge-speech.svg" width="48" alt="mora-speech badge">
</p>

Clean-room Japanese NLP, furigana alignment, themeable pitch-accent SVG contours, and content-addressed TTS caching — exposed over a single **OpenAPI 3.1** contract ([`spec/speech-v1.openapi.yaml`](../../spec/speech-v1.openapi.yaml)) with zero-dependency Ruby and TypeScript client SDKs.

## Components

| Component | Package / Image | Docs |
| --- | --- | --- |
| **FastAPI Sidecar Server** | PyPI `mora-speech` · Docker `ghcr.io/quintinadam/mora-speech` | [Server README](./server/README.md) |
| **Ruby Client SDK** | RubyGems `mora-speech` (stdlib `Net::HTTP`, zero deps) | [Ruby SDK README](./ruby/README.md) |
| **TypeScript Client SDK** | npm `@mora-jp/speech` (native `fetch`, zero deps) | [TS SDK README](./ts/README.md) |

## Endpoints

- `GET /health` — liveness, active NLP/TTS engines, BYO accent dictionary count, cache stats.
- `POST /v1/tokenize` — morphological tokens, lemmas, POS, readings, furigana spans, optional `<ruby>` HTML.
- `POST /v1/pitch/contour` — accent class (`heiban`, `atamadaka`, `nakadaka`, `odaka`, `unknown`), `H`/`L` steps, and accessible inline SVG (`light`, `dark`, or `monochrome`).
- `POST /v1/tts` — SHA-256 cached WAV synthesis (`mock`, `voicevox`, or `aivisspeech`) with optional `ffmpeg` loudness normalization.

## Clean-Room Policy

No licensed pitch-accent dictionaries (`kanjium_accents.txt`, JMdict) or neural voice weights are bundled anywhere in this package. Provide your own UTF-8 TSV/CSV accent file via `MORA_ACCENT_DICT_PATH` and optionally run VOICEVOX or AivisSpeech via Docker Compose profiles.

## License

MIT — see [`LICENSE`](../../LICENSE).
