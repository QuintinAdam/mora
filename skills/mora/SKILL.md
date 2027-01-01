---
name: mora
description: Engineering guide for building Japanese language-learning, kana-grading, pitch-accent, TTS, or FSRS-6 spaced-repetition applications with the Mora Suite (`mora-kana`, `mora-speech`, `mora-sim`) and `rehearse-rails`. Activate whenever a task involves Japanese mora segmentation, Hepburn romaji, learner kana diffing, confusable distractors, morphological furigana tokenization, SVG pitch-accent contours, local Japanese TTS sidecars, or FSRS-6 / SM-2 / Leitner curriculum workload simulation.
---

<!-- SPDX-License-Identifier: MIT -->

# Mora Suite — AI Agent Engineering Guide

**Mora** (`拍` / モーラ) is a modular, MIT-licensed, clean-room open-source suite for Japanese language-learning apps and spaced-repetition curricula. Each package is independently usable with contract-first parity specs under `spec/`.

## Suite Map

| Package | Ruby | TypeScript / JS | Server / CLI | Zero-dep? |
| --- | --- | --- | --- | --- |
| **`mora-kana`** | `mora-kana` (`Mora::Kana`, Ruby ≥ 3.2) | `@mora-jp/kana` (ESM + CJS + `.d.ts`) | — | Yes |
| **`mora-speech`** | `mora-speech` (`Mora::Speech::Client`) | `@mora-jp/speech` (`MoraSpeechClient`) | FastAPI / `uv` / Python 3.12 (`mora-speech`) | SDKs: Yes |
| **`mora-sim`** | — | `@mora-jp/sim` (engine + CLI) | `mora-sim` CLI & static Vite web playground | Core: Yes (zero runtime dependencies) |
| **FSRS-6 companion** | `rehearse-rails` (NOT `rehearse`) | — | — | Optional |

> **Important gem name note:** On RubyGems, `rehearse` is an unrelated 2012 stage-play gem. Always reference **`rehearse-rails`** when integrating FSRS-6 in Rails.

---

## 1. `mora-kana` — Segmentation, Transliteration, Learner Diffing & Distractors

Use `mora-kana` directly in-process—no network sidecar required.

### Core API Parity

| Ruby (`Mora::Kana`) | TypeScript (`@mora-jp/kana`) | Behavior |
| --- | --- | --- |
| `units(text)` | `units(text)` | Mora segmentation preserving `っ`, `ん`, `ー`, and small attaching kana (`きゃ`, `ふぁ`, `ティ`, `ディ`, `ウェ`, etc.) |
| `mora_count(text)` | `moraCount(text)` | Count of segmented morae |
| `to_hiragana(text)` / `to_katakana(text)` | `toHiragana(text)` / `toKatakana(text)` | Script conversion preserving `ー` and non-kana |
| `romaji(text, long_vowels: :kana)` | `romaji(text, { longVowels: "kana" \| "macron" })` | Modified Hepburn |
| `script_of(text)` | `scriptOf(text)` | `"hira"`, `"kata"`, or `"mixed"` |
| `dakuten_pair(char)` / `handakuten_pair(char)` | `dakutenPair(char)` / `handakutenPair(char)` | Unvoiced ↔ voiced (`う↔ゔ`), `は行 ↔ ぱ行` |
| `vowel_of(unit)` | `vowelOf(unit)` | Final vowel group (`あ`/`い`/`う`/`え`/`お`) |
| `long_vowels(text, starts: [], pos: [])` | `longVowels(text, { starts, pos })` | Intra-word long vowels without crossing morpheme boundaries or godan-u / i-adj endings |
| `features(text)` | `features(text)` | `{ sokuon, yoon, long, dakuten, handakuten, n }` |
| `chunks(text, max_mora: 2)` | `chunks(text, maxMora = 2)` | Pedagogical chunks avoiding orphan leading `っ`/`ん`/`ー` |
| `analyze(text)` | `analyze(text)` | Full immutable summary object |
| `confusables(unit, kind: :all)` | `confusables(unit, kind = "all")` | Filter `:visual`, `:voicing`, `:handakuten`, `:phonetic`, or `:all` |
| `distractors(word, count: 3, seed: nil)` | `distractors(word, { count, seed })` | Deterministic plausible multiple-choice distractors |

### Learner Diffing Contract

```ruby
diff = Mora::Kana.diff(expected, actual, particles: [], allow_long_vowel_variants: true)
diff.match?          # => true / false
diff.mora_error_rate # => Float (>= 0.0; insertions can exceed 1.0)
diff.counts_by_kind  # => Hash{ kind => count }
diff.ops             # => [{ op: "match"|"substitute"|"missing"|"extra", kind: ... }, ...]
diff.to_h            # => JSON-serializable hash
diff.to_html         # => <span class="mora-diff"> wrapping accessible <span class="mora-diff-op ..."> spans
```

**Canonical mistake taxonomy (`kind`):**
- Diacritics: `voicing`, `handakuten`, `bp_confusion`
- Length: `vowel_length_shortened`, `vowel_length_added`, `vowel_length_confused`
- Special morae: `sokuon_dropped`, `sokuon_added`, `hatsuon_dropped`, `hatsuon_added`
- Particles: `particle_dropped`, `particle_misread`
- Other: `visual_confusable`, `substitution`, `mora_dropped`, `mora_added`

**Accessibility rule:** Never communicate mistake kinds with color alone. Pair semantic colors (Washi Light / Sumi Dark tokens from `docs/BRAND_GUIDE.md`) with distinct underline/border styles (`dotted`, `double`, `wavy`, `dashed`, strikethrough), compact badges, and `data-kind` / `aria-label` attributes.

**Verification:** Both Ruby and TS test suites run against the shared fixture suite `spec/kana_cases.yaml`.

---

## 2. `mora-speech` — Local NLP, Pitch-Accent SVG & TTS Sidecar

Single OpenAPI 3.1 contract (`spec/speech-v1.openapi.yaml`) served by Python 3.12 / FastAPI / `uv`.

| Endpoint | Purpose | Modes / Backends |
| --- | --- | --- |
| `GET /health` | Liveness, active engines, BYO dict entry count, TTS backend, cache stats | Always available |
| `POST /v1/tokenize` | Tokenization, lemmas, POS, readings, aligned furigana spans `[{surface, reading, is_kanji}]`, optional `<ruby>` HTML | `sudachi` (Docker default), `ginza`, `pyopenjtalk`, `mock` (Python default) |
| `POST /v1/pitch/contour` | Accent class (`heiban` `0`, `atamadaka` `1`, `nakadaka` `2..N-1`, `odaka` `N`), `H`/`L` steps, accessible inline SVG | BYO TSV/CSV lookup + explicit caller nucleus override |
| `POST /v1/tts` | Audio synthesis with SHA-256 disk/memory cache & optional `ffmpeg` `-16 LUFS` normalization | `voicevox`, `aivisspeech`, `mock` (pure-Python PCM/WAV) |

> **Environment defaults:** Running the Python server directly defaults to `MORA_NLP_ENGINE=mock` (when `sudachipy` is not installed) and no disk TTS cache (`MORA_TTS_CACHE_DIR` unset). The Docker image defaults to `MORA_NLP_ENGINE=sudachi` and `MORA_TTS_CACHE_DIR=/var/cache/mora/tts` (`MORA_TTS_ENGINE=mock` in both).

### Thin Client SDKs

- **Ruby:** `Mora::Speech::Client.new(base_url: ENV.fetch("MORA_SPEECH_URL", "http://localhost:8000"), open_timeout: 5, read_timeout: 30)`
  - Methods: `#health`, `#tokenize`, `#pitch_contour`, `#tts`
  - Uses stdlib `Net::HTTP` + `JSON` (zero runtime dependencies).
- **TypeScript:** `MoraSpeechClient` using native `fetch` (zero runtime dependencies).

### BYO Accent Dictionary Rule

Configure via `MORA_ACCENT_DICT_PATH` pointing to a **user-supplied** UTF-8 TSV or CSV:
- 2-column format: `reading\taccent_nucleus` (e.g., `はし\t1`)
- 3-column format: `surface\treading\taccent_nucleus` (e.g., `箸\tはし\t1`)
- Alternate nuclei preserved as `alts` (e.g., `1,0`).

### Resiliency Pattern

Treat `mora-speech` as an optional enrichment sidecar in web apps: call `#tokenize`, `#pitch_contour`, and `#tts` from background jobs (see `templates/rails-rehearse-mora/app/jobs/enrich_japanese_card_job.rb`), persist results on the card, and handle connection errors/timeouts gracefully with structured logging.

---

## 3. `mora-sim` — FSRS-6 Curriculum & Workload Simulator

Deterministic TypeScript simulator (`@mora-jp/sim`) verified against `spec/fsrs6_vectors.json` (open-spaced-repetition FSRS-6, 21-parameter formula).

- **Schedulers:** `fsrs6` (accepts custom 21-float weights from `rehearse-rails`), `sm2`, `leitner` (5-box: `1, 2, 4, 8, 16` days).
- **Determinism:** Seeded PRNG (`mulberry32`) for reproducible CLI, CI, and browser runs.
- **Presets:** `kana-spiral`, `core-2k-jp`, `kanji-dag`, `medical-cert`.

```bash
# Compare FSRS-6 against SM-2 and Leitner over 180 days
mora-sim run core-2k-jp --days 180 --target-retention 0.90 --compare sm2,leitner --format table

# List built-in presets or validate a custom DAG curriculum YAML
mora-sim presets
mora-sim validate my-curriculum.yml
```

Pass exported FSRS-6 weights directly with `--weights '[w0,w1,...,w20]'`.

---

## 4. Rails + `rehearse-rails` Integration Pattern

Copy from `templates/rails-rehearse-mora/` instead of inventing glue code:

1. **Grade answers:** Wrap `Mora::Kana.diff` to classify exact error kinds, compute `mora_error_rate`, and map results to FSRS ratings (`:easy` fast exact, `:good` exact, `:hard` single minor phonetic/diacritic/length slip within error-rate threshold, `:again` otherwise).
2. **Seed distractors:** Call `Mora::Kana.distractors(reading, count: 3, seed: card.id)` instead of hardcoding quiz options.
3. **Enrich cards asynchronously:** Enqueue an ActiveJob that calls `Mora::Speech::Client#tokenize`, `#pitch_contour`, and `#tts`.
4. **Render accessible feedback:** Use `mora_diff.css` tokens (`#F7F4EE`/`#141519`, Shu `#C83E2B`, Ai `#24406A`, Matcha `#3B7A57`, Kitsune `#B37419`, min `16px` kana, `tabular-nums`).

---

## 5. Clean-Room & BYO-Data Compliance Checklist

Before generating fixtures, Docker configs, commits, or PRs:

- [ ] **Never bundle `kanjium_accents.txt`** or any proprietary/restricted pitch-accent dictionary in git, Docker images, gems, npm tarballs, or PyPI wheels.
- [ ] **Never bundle JMdict / EDRDG dumps**, UniDic binaries, or proprietary lexicons.
- [ ] **Never bundle generated neural audio weights** (VOICEVOX / AivisSpeech models run in opt-in Compose profiles only).
- [ ] **Never commit `.env` files, API tokens, or personal user study logs/data.**
- [ ] **Synthetic fixtures only:** Keep tests to minimal everyday public-domain examples.
- [ ] **Add `SPDX-License-Identifier: MIT`** headers to newly authored source files.
- [ ] **Document attribution** for runtime libraries and published algorithms (e.g., FSRS-6) in `THIRD_PARTY_NOTICES.md`.
