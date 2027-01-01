# Mora (拍) Suite Wiki

Welcome to the official documentation wiki for the **Mora Suite** — clean-room open-source Japanese tooling spanning writing (`mora-kana`), speech and pitch accent (`mora-speech`), and spaced-repetition curriculum simulation (`mora-sim`).

## Suite Overview

| Package | Registries | Contract | Highlights |
| --- | --- | --- | --- |
| **`mora-kana`** | RubyGems `mora-kana` · npm `@mora-jp/kana` | `spec/kana_cases.yaml` (**326** vectors) | Zero-dependency mora segmentation, Modified Hepburn romaji, Needleman–Wunsch learner diffing, accessible HTML, deterministic distractors |
| **`mora-speech`** | PyPI `mora-speech` · GHCR `ghcr.io/quintinadam/mora-speech` · RubyGems `mora-speech` · npm `@mora-jp/speech` | `spec/speech-v1.openapi.yaml` (OpenAPI 3.1) | FastAPI sidecar with Sudachi/mock NLP, BYO TSV/CSV accent lookup, themeable SVG pitch contours, SHA-256 cached TTS |
| **`mora-sim`** | npm `@mora-jp/sim` · [Live Web Playground](https://quintinadam.github.io/mora/) | `spec/fsrs6_vectors.json` (**31** vectors, `max\|ΔS\| = 4.974e-14`) | Deterministic FSRS-6 (21-param), SM-2, and Leitner DAG simulator & CLI |

## Guides in This Wiki

1. **[Mora Kana Guide & Diffing](Mora-Kana-Guide-and-Diffing)** — segmentation rules, morpheme-aware long-vowel detection, mistake taxonomy, accessible diff HTML, and distractor generation.
2. **[Running Mora Speech Locally & BYO Accent Dictionaries](Running-Mora-Speech-Locally-and-BYO-Accent-Dictionaries)** — Docker Compose profiles (`mock`, `voicevox`, `aivisspeech`), `uv` local dev, `MORA_ACCENT_DICT_PATH` TSV/CSV format, and caching.
3. **[Simulating Curricula with Mora Sim](Simulating-Curricula-with-Mora-Sim)** — built-in presets, custom YAML/JSON DAG curricula, CLI exports (`table`, `json`, `csv`, `svg`), and custom 21-parameter FSRS-6 weights.
4. **[Pairing Mora with Rehearse-Rails](Pairing-Mora-with-Rehearse-Rails)** — drop-in Rails starter recipe mapping learner diffs, distractors, ActiveJob enrichment, and shared FSRS-6 weights.

## Clean-Room & BYO-Data Principles

- Zero licensed corpora (`kanjium_accents.txt`, JMdict, EDRDG dumps) are bundled anywhere in git, Docker images, RubyGems, npm tarballs, or PyPI wheels.
- Zero neural voice weights or generated audio packs are committed to the repository.
- Zero telemetry or tracking across libraries, sidecar, CLI, and web playground.
- All packages are licensed under the **MIT License**.
