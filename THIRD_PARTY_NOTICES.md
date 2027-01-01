# Third-Party Notices & Attributions

The **Mora Suite** (`mora-kana`, `mora-speech`, `mora-sim`) is released under the [MIT License](./LICENSE). It incorporates, references, or integrates optionally with the following open-source projects, algorithms, typefaces, and external engines:

---

## 1. Spaced Repetition Algorithm Reference

- **FSRS-6 (Free Spaced Repetition Scheduler)**
  - **Reference**: [`open-spaced-repetition/fsrs4anki`](https://github.com/open-spaced-repetition/fsrs4anki) & [`open-spaced-repetition/py-fsrs`](https://github.com/open-spaced-repetition/py-fsrs) (6.x default 21-parameter weights)
  - **License**: MIT License
  - **Usage**: `packages/mora-sim/core/src/fsrs6.ts` is a clean-room TypeScript implementation of the published FSRS-6 21-parameter power-law memory model, validated against `spec/fsrs6_vectors.json`. No upstream source code is copied verbatim.

---

## 2. Optional `mora-speech` NLP Engines

The core `mora-speech` FastAPI sidecar runs with a zero-download deterministic `mock` tokenizer by default. Optional extras install the following third-party NLP libraries at user or container-build time (never committed as binaries in this repository):

| Extra | Package | License | Usage |
| :--- | :--- | :--- | :--- |
| `[sudachi]` (default Docker image) | [`sudachipy`](https://github.com/WorksApplications/SudachiPy) (`0.6.11`) | Apache-2.0 | Morphological tokenization and reading extraction |
| `[sudachi]` (default Docker image) | [`sudachidict-core`](https://github.com/WorksApplications/SudachiDict) (`20260723`) | Apache-2.0 | Core dictionary for SudachiPy (installed from PyPI at build time; not committed to git) |
| `[ginza]` (optional) | [`spacy`](https://github.com/explosion/spaCy) (`3.8.21`) | MIT | NLP pipeline runtime for GiNZA |
| `[ginza]` (optional) | [`ja-ginza`](https://github.com/megagonlabs/ginza) (`5.3.0`) | MIT | Bunsetsu chunking and dependency grouping hook |
| `[openjtalk]` (optional) | [`pyopenjtalk-plus`](https://github.com/tsukumijima/pyopenjtalk-plus) (`0.4.1.post11`) | MIT (wrapper) / Modified BSD (Open JTalk core) | Japanese TTS frontend tokenization hook |

---

## 3. Core Python Runtime Dependencies (`mora-speech/server`)

| Package | Locked Version | License | Usage |
| :--- | :--- | :--- | :--- |
| [`fastapi`](https://github.com/fastapi/fastapi) | `0.170.9` | MIT | OpenAPI 3.1 HTTP API framework |
| [`uvicorn`](https://github.com/encode/uvicorn) | `0.58.0` | BSD-3-Clause | ASGI server (`[standard]` extras) |
| [`pydantic`](https://github.com/pydantic/pydantic) | `2.14.4` | MIT | Request/response schema validation |
| [`httpx`](https://github.com/encode/httpx) | `0.29.0` | BSD-3-Clause | HTTP client for optional external TTS engines |

- **System tool (optional, Docker image)**: [`ffmpeg`](https://ffmpeg.org/) (LGPL-2.1+ / GPL depending on distro build) is installed via `apt-get` in the runtime image strictly for optional `-16 LUFS` WAV loudness normalization when requested.
- **Zero-dependency packages**: `mora-kana` (Ruby & TypeScript), `mora-speech` client SDKs (Ruby & TypeScript), and `@mora-jp/sim` core have **zero** runtime dependencies.

---

## 4. Build, Packaging & Test Dev Dependencies

Not shipped inside production libraries or runtime containers:

- **Python**: [`hatchling`](https://github.com/pypa/hatchling) (MIT, build backend), [`pytest`](https://github.com/pytest-dev/pytest) (`9.2.0`, MIT), [`ruff`](https://github.com/astral-sh/ruff) (`0.17.8`, MIT).
- **TypeScript / Node.js**: [`vite`](https://github.com/vitejs/vite) (`^6.0.7`, MIT), [`tsup`](https://github.com/egoist/tsup) (`^8.3.0` / `^8.5.0`, MIT), [`vitest`](https://github.com/vitest-dev/vitest) (`^2.1.0` / `^3.1.0`, MIT), [`typescript`](https://github.com/microsoft/TypeScript) (`^5.6.0`–`^5.8.0`, Apache-2.0), [`yaml`](https://github.com/eemeli/yaml) (`^2.7.0`, ISC), `@types/node` (MIT).
- **Ruby**: Standard library `rake` and `minitest` (Ruby / MIT).

---

## 5. Typography (Google Fonts — SIL Open Font License 1.1)

The Mora Sim web playground (`packages/mora-sim/web/index.html`) loads the following open-source font families from Google Fonts, each licensed under the **SIL Open Font License 1.1 (OFL-1.1)**:

- **Instrument Serif** — Rodrigo Fuenzalida, Jordan Egstad (<https://fonts.google.com/specimen/Instrument+Serif>)
- **Inter** — Rasmus Andersson (<https://fonts.google.com/specimen/Inter>)
- **Noto Sans JP** — Google (<https://fonts.google.com/specimen/Noto+Sans+JP>)
- **IBM Plex Mono** — Mike Abbink, Bold Monday / IBM (<https://fonts.google.com/specimen/IBM+Plex+Mono>)

Full SIL Open Font License 1.1 text: <https://openfontlicense.org/open-font-license-official-text/>

---

## 6. External Bring-Your-Own (BYO) TTS Engines (Never Bundled)

`mora-speech` defaults to a pure-Python deterministic `mock` WAV synthesizer. Users may optionally connect locally hosted external engines via Docker Compose profiles:

- **[VOICEVOX](https://voicevox.hiroshiba.jp/) / [VOICEVOX Engine](https://github.com/VOICEVOX/voicevox_engine)** (`voicevox/voicevox_engine:cpu-latest`, LGPL-3.0 engine; individual speaker voices carry separate character & credit terms)
  - Terms of Use: <https://voicevox.hiroshiba.jp/term/>
- **[AivisSpeech Engine](https://github.com/Aivis-Project/AivisSpeech-Engine)** (`ghcr.io/aivis-project/aivisspeech-engine:cpu-latest`, LGPL-3.0 engine; individual voice models carry separate terms)

**No VOICEVOX, AivisSpeech, or neural TTS model weights or generated audio files are bundled, redistributed, or committed in this repository.** Users who synthesize or redistribute audio with external engines must retain all required upstream speaker credits (e.g., `VOICEVOX:<speaker>`) and comply with each voice library's published terms of use.

---

## 7. Clean-Room & Zero Bundled Corpora Statement

The Mora Suite is strictly clean-room:

- **No `kanjium_accents.txt`** or proprietary/restricted pitch-accent dictionaries are bundled in git, Docker images, RubyGems, npm tarballs, or PyPI wheels. Users may supply their own UTF-8 TSV/CSV accent file at runtime via `MORA_ACCENT_DICT_PATH`.
- **No JMdict / EDRDG dictionary dumps**, proprietary lexicons, or UniDic binary files are committed to this repository.
- **No neural audio weights** or pre-generated `.wav`/`.mp3` audio packs are bundled.
- Test fixture [`packages/mora-speech/server/tests/fixtures/demo_accents.tsv`](./packages/mora-speech/server/tests/fixtures/demo_accents.tsv) contains only 18 synthetic everyday textbook examples (e.g., `箸`/`橋`, `雨`/`飴`, `さくら`) created solely for automated unit tests.
- All kana/romaji/confusable tables in `mora-kana` and spec vectors in `spec/` are original clean-room implementations.
