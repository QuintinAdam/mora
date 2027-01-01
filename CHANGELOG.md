# Changelog

All notable changes to the **Mora Suite** (`mora-kana`, `mora-speech`, `mora-sim`) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and releases adhere to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2027-01-01

### Added

#### Suite & Contracts (`spec/`)
- Initial clean-room monorepo layout with independently publishable Ruby, TypeScript, and Python packages under MIT license.
- `spec/kana_cases.yaml`: **326** cross-language parity vectors covering segmentation, mora counting, script conversion, Modified Hepburn romaji, long-vowel morpheme rules, feature flags, pedagogical chunks, Needleman–Wunsch learner diffing, confusables, and deterministic distractors.
- `spec/speech-v1.openapi.yaml`: OpenAPI 3.1 contract for `mora-speech`.
- `spec/fsrs6_vectors.json`: **31** deterministic FSRS-6 reference vectors matching `open-spaced-repetition/py-fsrs` 6.x (`max|ΔS| = 4.974e-14`).
- `THIRD_PARTY_NOTICES.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CITATION.cff`, and comprehensive `.github/` workflows (CI, GitHub Pages, Wiki Sync, CodeQL, OpenSSF Scorecard, Lychee link check, Tag Release, Dependabot, issue & PR templates).

#### `mora-kana` (Ruby `mora-kana` & npm `@mora-jp/kana`)
- Zero-dependency mora segmentation including modern katakana loanword combos (`ティ`, `ディ`, `ファ`, `ウェ`, etc.), `っ`, `ん`, and `ー`.
- Script conversion (`to_hiragana`/`toHiragana`, `to_katakana`/`toKatakana`), `script_of`/`scriptOf`, Modified Hepburn `romaji`, voicing/handakuten pairs, `vowel_of`/`vowelOf`, morpheme/POS-aware `long_vowels`/`longVowels`, `features`, pedagogical `chunks`, and immutable `analyze`.
- Weighted Needleman–Wunsch learner `diff` with mistake taxonomy (`voicing`, `handakuten`, `bp_confusion`, `vowel_length_*`, `sokuon_*`, `hatsuon_*`, `particle_*`, `visual_confusable`, etc.) and accessible non-color-only HTML output.
- Clean-room visual & phonetic `confusables` lookup and seeded `distractors` generator.

#### `mora-speech` (PyPI `mora-speech`, GHCR image, Ruby `mora-speech`, npm `@mora-jp/speech`)
- FastAPI sidecar (`packages/mora-speech/server`) exposing `GET /health`, `POST /v1/tokenize`, `POST /v1/pitch/contour`, and `POST /v1/tts`.
- Pluggable NLP engines (`sudachi`, optional `ginza` & `pyopenjtalk`, deterministic `mock` for CI).
- Bring-Your-Own (BYO) UTF-8 TSV/CSV pitch-accent loader via `MORA_ACCENT_DICT_PATH` (zero licensed corpora bundled) and accessible themeable inline SVG pitch-accent renderer (*heiban*, *atamadaka*, *nakadaka*, *odaka*).
- Unified TTS adapter (`mock` contoured PCM/WAV synthesizer, optional `voicevox` & `aivisspeech` Docker Compose profiles) with SHA-256 content-addressed caching and optional `ffmpeg` loudness normalization.
- Zero-dependency Ruby (`Net::HTTP`) and TypeScript (`fetch`) client SDKs.

#### `mora-sim` (npm `@mora-jp/sim` CLI & Web Playground)
- Deterministic seeded simulation engine comparing **FSRS-6** (21-parameter), **SM-2**, and **Leitner** with prerequisite DAG unlock gating, daily caps, backlog carryover, and burnout threshold detection.
- Built-in curriculum presets: `kana-spiral`, `core-2k-jp`, `kanji-dag`, and `medical-cert`.
- CLI (`mora-sim run|presets|validate`) supporting `table`, `json`, `csv`, and standalone `svg` exports plus custom 21-parameter FSRS-6 `--weights`.
- Zero-backend Vite + TypeScript Web Playground & Suite Hub deployed to GitHub Pages with shareable URL hash state, Washi Light / Sumi Dark themes, and interactive `mora-kana` diff & `mora-speech` pitch galleries.

#### Templates & Agent Skills
- `templates/rails-rehearse-mora/`: drop-in Rails + `rehearse-rails` + `mora-kana` + `mora-speech` starter recipe.
- `skills/mora/SKILL.md`: agent skill pack for building Japanese-learning and SRS apps with Mora.
