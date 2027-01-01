# Mora Suite — Architecture & Package Boundary RFC

> **Status:** Phase 0 RFC (Pending Sign-Off)  
> **Date:** 2027-01-01  
> **License:** MIT (clean-room open source)  
> **Author:** Quintin Adam (`QuintinAdam`)

---

## 1. Vision & Modular Suite Philosophy

**Mora** (**拍** / モーラ — the rhythmic timing unit of Japanese speech) is a cohesive, modular open-source suite for developers building Japanese language-learning applications, linguistic tools, and spaced-repetition curricula.

The suite follows three design principles:

1. **Independently usable, cleanly composable.** Each package (`mora-kana`, `mora-speech`, `mora-sim`) ships its own manifest, tests, and documentation so teams can adopt a single library without pulling in the rest of the suite.
2. **Contract-first parity.** Shared, language-agnostic specifications under `spec/` guarantee identical behavior across Ruby, TypeScript, and Python implementations.
3. **Clean-room & BYO-data.** Zero licensed corpora, zero proprietary pitch-accent dictionaries, zero generated voice weights, and zero personal data are bundled anywhere in the repository.

```mermaid
flowchart LR
  subgraph Client["App / Frontend (Browser / Node / Rails)"]
    UI["Learner UI"]
    MK_TS["@mora-jp/kana (TS)"]
    MS_TS["@mora-jp/speech (TS SDK)"]
    SIM["@mora-jp/sim (Playground & CLI)"]
  end

  subgraph Backend["Ruby / Rails Backend"]
    MK_RB["mora-kana (Ruby Gem)"]
    MS_RB["mora-speech (Ruby SDK)"]
    RR["rehearse / rehearse-rails (FSRS-6)"]
  end

  subgraph Sidecar["Local Docker / uv Service"]
    API["mora-speech Server (FastAPI)"]
    NLP["Sudachi / GiNZA / Mock"]
    PITCH["Pitch Contour & SVG Engine"]
    BYO["BYO Accent TSV/CSV"]
    TTS["TTS Adapter (VOICEVOX / Aivis / Mock)"]
  end

  subgraph Specs["Shared Contracts (spec/)"]
    S1["kana_cases.yaml"]
    S2["speech-v1.openapi.yaml"]
    S3["fsrs6_vectors.json"]
  end

  UI --> MK_TS
  UI --> MS_TS
  UI --> RR
  RR --> MK_RB
  RR --> MS_RB
  RR -. "21-param FSRS-6 weights" .-> SIM
  MS_TS --> API
  MS_RB --> API
  API --> NLP
  API --> PITCH
  BYO --> PITCH
  API --> TTS
  S1 -. "verifies" .-> MK_RB
  S1 -. "verifies" .-> MK_TS
  S2 -. "defines" .-> API
  S3 -. "verifies" .-> SIM
```

---

## 2. Registry & Namespace Availability Audit

All candidate package names and namespaces were checked live on **2027-01-01**:

| Registry | Identifier | HTTP Status | Status | Notes |
| --- | --- | --- | --- | --- |
| **RubyGems** | `mora-kana` | `404` | Available | Recommended gem name |
| **RubyGems** | `mora-speech` | `404` | Available | Recommended gem name |
| **RubyGems** | `mora-sim` | `404` | Available | Reserved for future Ruby wrapper |
| **RubyGems** | `mora` | `404` | Available | Optional umbrella/meta gem |
| **RubyGems** | `rehearse` | `200` | Taken (unrelated) | Unrelated 2012 stage-play gem (`nickbulmer/rehearse`) |
| **RubyGems** | `rehearse-rails` | `404` | Available | Target Rails FSRS-6 companion gem |
| **npm** | `@mora-jp/kana` | `404` | Available | Recommended scoped package |
| **npm** | `@mora-jp/speech` | `404` | Available | Recommended scoped package |
| **npm** | `@mora-jp/sim` | `404` | Available | Recommended scoped package |
| **npm** | `@mora-jp` (org) | `403` / no user | Available (unclaimed) | Requires manual org creation on npmjs.com before first publish |
| **npm** | `mora-kana` / `mora-speech` / `mora-sim` | `404` | Available | Fallback if unscoped packages are preferred |
| **PyPI** | `mora-speech` | `404` | Available | Recommended server package name |
| **PyPI** | `mora-kana` / `mora-sim` | `404` | Available | Reserved |
| **GitHub** | `github.com/QuintinAdam/mora` | `404` | Available | Recommended default repo (matches `QuintinAdam/chiren`) |
| **GitHub** | `github.com/mora-jp` (org) | `404` | Available | Alternative org option |
| **GHCR** | `ghcr.io/quintinadam/mora-speech` | `401` | Available | Container registry target under `QuintinAdam` |

> **Recommendation (pending sign-off):** Host the monorepo at `github.com/QuintinAdam/mora` with container image `ghcr.io/quintinadam/mora-speech` and GitHub Pages at `https://quintinadam.github.io/mora/`, matching the established `QuintinAdam/chiren` pattern. Claim the `@mora-jp` org on npmjs.com prior to the first npm release.

---

## 3. Monorepo Directory Layout & Independent Publishability

```text
mora/
├── packages/
│   ├── mora-kana/
│   │   ├── ruby/                  # mora-kana.gemspec (zero runtime deps, Ruby >= 3.2)
│   │   └── ts/                    # @mora-jp/kana package.json (ESM + CJS + .d.ts)
│   ├── mora-speech/
│   │   ├── server/                # pyproject.toml (uv, Python 3.12, FastAPI), Dockerfile, compose
│   │   ├── ruby/                  # mora-speech.gemspec (zero deps, stdlib Net::HTTP)
│   │   └── ts/                    # @mora-jp/speech package.json (zero deps, native fetch)
│   └── mora-sim/
│       ├── core/                  # @mora-jp/sim package.json (engine + CLI bin `mora-sim`)
│       └── web/                   # Vite + TS static interactive playground (GitHub Pages)
├── spec/
│   ├── kana_cases.yaml            # 200+ cross-language mora/kana/romaji/diff/confusable vectors
│   ├── speech-v1.openapi.yaml     # OpenAPI 3.1 contract for mora-speech
│   └── fsrs6_vectors.json         # Deterministic FSRS-6 numerical parity vectors (vs py-fsrs)
├── templates/
│   └── rails-rehearse-mora/       # Starter recipe wiring Rails + rehearse-rails + mora-*
├── skills/
│   └── mora/
│       └── SKILL.md               # Agent skill pack for building Japanese/SRS apps with Mora
├── docs/
│   ├── ARCHITECTURE.md            # This RFC
│   ├── BRAND_GUIDE.md             # Visual identity & design tokens
│   ├── PLAN.md                    # Multi-session build & launch roadmap
│   ├── assets/                    # Brand SVGs, pitch gallery, architecture diagram
│   ├── promo/                     # Launch video & README preview GIF (Phase 3B)
│   └── wiki/                      # GitHub Wiki source synced via wiki-sync.yml
└── .github/
    └── workflows/                 # ci, codeql, scorecard, links, pages, release, wiki-sync
```

**Why this structure splits cleanly:** Each subdirectory containing a `*.gemspec`, `package.json`, or `pyproject.toml` has no relative runtime imports into sibling packages. Shared fixtures in `spec/` are referenced only during tests and contract checks, so any package can be published independently to RubyGems, npm, PyPI, or GHCR—or extracted with `git subtree split` into a standalone repository.

---

## 4. Package 4A — `mora-kana`

Zero-dependency kana segmentation, transliteration, learner-diffing, and confusables library published simultaneously as:

- **Ruby gem:** `mora-kana` (`Mora::Kana`, Ruby `>= 3.2`, zero runtime dependencies)
- **TypeScript / JS package:** `@mora-jp/kana` (ESM + CJS + `.d.ts`, zero runtime dependencies)

### 4.1 Core Linguistic API

| Ruby (`Mora::Kana`) | TypeScript (`@mora-jp/kana`) | Behavior |
| --- | --- | --- |
| `units(text)` | `units(text)` | Mora/unit segmentation preserving `っ` (sokuon), `ん` (hatsuon), `ー` (chouon), and small attaching kana (`きゃ`, `ふぁ`, `ティ`, `ディ`, `ウェ`, etc.) |
| `mora_count(text)` | `moraCount(text)` | Count of segmented morae |
| `to_hiragana(text)` | `toHiragana(text)` | Katakana (`ァ`–`ヶ`) → Hiragana, preserving `ー` and non-kana |
| `to_katakana(text)` | `toKatakana(text)` | Hiragana (`ぁ`–`ゖ`) → Katakana |
| `romaji(text, long_vowels: :kana)` | `romaji(text, { longVowels: "kana" \| "macron" })` | Modified Hepburn with configurable long-vowel output |
| `script_of(text)` | `scriptOf(text)` | Returns `"hira"`, `"kata"`, or `"mixed"` |
| `dakuten_pair(char)` | `dakutenPair(char)` | Maps unvoiced ↔ voiced counterpart (including `う↔ゔ`) |
| `handakuten_pair(char)` | `handakutenPair(char)` | Maps `は行 ↔ ぱ行` |
| `vowel_of(unit)` | `vowelOf(unit)` | Final vowel group (`あ`, `い`, `う`, `え`, `お`) |
| `long_vowels(text, starts: [], pos: [])` | `longVowels(text, { starts, pos })` | Detects intra-word long-vowel patterns without merging across morpheme boundaries or godan-u / i-adj endings |
| `features(text)` | `features(text)` | `{ sokuon, yoon, long, dakuten, handakuten, n }` |
| `chunks(text, max_mora: 2)` | `chunks(text, maxMora = 2)` | Pedagogical chunks avoiding orphan leading specials (`っ`/`ん`/`ー`) |
| `analyze(text)` | `analyze(text)` | Full immutable summary object |

### 4.2 Unit-by-Unit Learner Diffing

```ruby
result = Mora::Kana.diff(expected, actual, particles: [], allow_long_vowel_variants: true)
```

- **Alignment:** Weighted Needleman–Wunsch global alignment over segmented mora units:
  - Exact match (or allowed particle pronunciation `は→ワ`, `へ→エ`, `を→オ`, or allowed long-vowel variant `ー`/`う`/`お`): cost `0.0`
  - Voicing, handakuten, or `b/p` confusion pair: cost `0.55`
  - Visual confusable pair or shared consonant/vowel: cost `0.75`
  - General substitution or gap (missing/extra): cost `1.0`
- **Operation enum (`op`):** `"match"`, `"substitute"`, `"missing"`, `"extra"`
- **Mistake taxonomy (`kind`):**
  - `voicing` (`か↔が`, `さ↔ざ`, `た↔だ`, `は↔ば`, `う↔ゔ`)
  - `handakuten` (`は↔ぱ`)
  - `bp_confusion` (`ば↔ぱ`)
  - `vowel_length_shortened` / `vowel_length_added` / `vowel_length_confused`
  - `sokuon_dropped` / `sokuon_added`
  - `hatsuon_dropped` / `hatsuon_added`
  - `particle_dropped` / `particle_misread`
  - `visual_confusable` (`ぬ/め`, `わ/れ/ね`, `シ/ツ`, `ソ/ン`, etc.)
  - `substitution` / `mora_dropped` / `mora_added`
- **Result payload:** `match?`/`match`, `mora_error_rate`/`moraErrorRate`, `ops` array, `counts_by_kind`/`countsByKind`, `to_h`/`toJSON`, and accessible `to_html`/`toHtml` returning `<span class="mora-diff-op ...">` markup with non-color-only ARIA/data attributes.

### 4.3 Confusables & Distractor Seeder

- Curated clean-room **visual** (`ぬ/め`, `わ/れ/ね`, `る/ろ`, `は/ほ`, `ま/も`, `あ/お`, `シ/ツ`, `ソ/ン`, `ク/ワ`, `ウ/フ`, `コ/ユ`, `チ/テ`, `マ/ム`, `ノ/メ`, `ラ/フ`, etc.) and **phonetic/voicing** confusable tables.
- `confusables(unit, kind: :all)` returns ranked confusable candidates filtered by `:visual`, `:voicing`, `:handakuten`, `:phonetic`, or `:all`.
- `distractors(word, count: 3, seed: nil)` deterministically synthesizes plausible multiple-choice distractors (voicing flips, vowel-length shifts, sokuon toggles, visual lookalikes) ready to feed directly into quiz UIs or `rehearse-rails`.

### 4.4 Cross-Language Parity Contract

Both `packages/mora-kana/ruby` (Minitest) and `packages/mora-kana/ts` (Vitest) execute against the single shared fixture suite `spec/kana_cases.yaml` containing **200+ vectors** covering segmentation, loanword combos, script conversion, Hepburn romaji, long vowels, learner diffs, error taxonomies, and confusables.

---

## 5. Package 4B — `mora-speech`

A lightweight, containerized **Python 3.12 / FastAPI / `uv`** sidecar exposing one clean OpenAPI 3.1 contract (`spec/speech-v1.openapi.yaml`), paired with zero-dependency **Ruby** and **TypeScript** client SDKs.

### 5.1 HTTP API Surface (`spec/speech-v1.openapi.yaml`)

| Endpoint | Purpose | Engines / Modes |
| --- | --- | --- |
| `GET /health` | Liveness, active engines, BYO accent dict count, TTS backend status, cache stats | Always available |
| `POST /v1/tokenize` | Morphological tokenization, lemmatization, POS, readings, character-aligned furigana spans (`[{surface, reading, is_kanji}]`), optional `<ruby>` HTML | `sudachi` (default, `sudachipy` + `sudachidict-core`), optional `ginza` (bunsetsu), optional `pyopenjtalk`, deterministic `mock` (CI) |
| `POST /v1/pitch/contour` | Accent class (`heiban` `0`, `atamadaka` `1`, `nakadaka` `2..N-1`, `odaka` `N`), mora-by-mora `H`/`L` steps, and accessible themeable **SVG pitch-accent diagram** | BYO TSV/CSV lookup + explicit caller-supplied nucleus override |
| `POST /v1/tts` | Synthesize pronunciation audio with SHA-256 content-addressed disk/memory caching and optional `ffmpeg` loudness normalization (`-16 LUFS`) | `voicevox`, `aivisspeech`, deterministic `mock` (pure-Python PCM/WAV synth reflecting mora count & pitch contour) |

### 5.2 BYO Accent Dictionary Policy

- **Strict clean-room rule:** Zero licensed pitch-accent corpora (e.g., `kanjium_accents.txt`) are bundled in git, Docker images, or PyPI wheels.
- Configure via `MORA_ACCENT_DICT_PATH` pointing to a user-supplied UTF-8 TSV or CSV file supporting:
  - 2-column format: `reading\taccent_nucleus` (e.g., `はし\t1`)
  - 3-column format: `surface\treading\taccent_nucleus` (e.g., `箸\tはし\t1`)
- Multiple comma-separated or alternate nuclei (e.g., `1,0`) are preserved as `alts`.
- A tiny (~15-entry) synthetic public-domain fixture lives strictly in `tests/fixtures/` for CI smoke testing and BYO loader docs.

### 5.3 Accessible SVG Pitch-Accent Renderer

- Renders crisp inline SVG with:
  - Filled circles for word morae connected by a continuous contour stroke
  - Hollow dashed trailing particle node (e.g., `が`) to disambiguate *heiban* vs. *odaka*
  - Explicit downstep hook / drop marker (`┐`) styled with Shu Vermilion (`#C83E2B`)
  - `<title>` and `<desc>` ARIA accessibility labels plus CSS custom properties for seamless Washi light / Sumi dark theming

### 5.4 Deployment & Thin Client SDKs

- **Docker Compose:** Multi-stage `uv` container image with profiles:
  - Default (`docker compose up`): `mora-speech` server with `mock` TTS + `sudachi`/`mock` NLP
  - `--profile voicevox`: attaches local `voicevox/voicevox_engine`
  - `--profile aivisspeech`: attaches local AivisSpeech container
- **Ruby SDK (`packages/mora-speech/ruby`):** Zero external runtime dependencies (uses stdlib `Net::HTTP` + `JSON`). Exposes `Mora::Speech::Client#health`, `#tokenize`, `#pitch_contour`, `#tts`.
- **TypeScript SDK (`packages/mora-speech/ts`):** Zero external runtime dependencies (uses native `fetch`). Exposes `MoraSpeechClient` with full TypeScript types matching `spec/speech-v1.openapi.yaml`.

---

## 6. Package 4C — `mora-sim`

Curriculum and spaced-repetition workload simulator built in TypeScript (`@mora-jp/sim`), shipping both a **CLI** and a **zero-backend Interactive Web Playground** deployed to GitHub Pages.

### 6.1 Simulation Engine (`packages/mora-sim/core`)

- **Schedulers:**
  - **FSRS-6 (21-parameter):** Exact clean-room port of the published FSRS-6 algorithm (default 21 weights matching `py-fsrs` 6.x and `chiren/core/srs.blood`), accepting custom 21-parameter weight arrays exported from `rehearse` / `rehearse-rails`.
  - **SM-2:** Classic SuperMemo-2 ease-factor baseline.
  - **Leitner:** 5-box fixed-interval progression baseline (`1, 2, 4, 8, 16` days).
- **Determinism:** Seeded PRNG (`mulberry32`) so identical inputs produce bit-identical runs across CLI, CI, and browser.
- **Curriculum Model (YAML/JSON):**
  - Supports card decks, prerequisite DAG unlock edges (`requires: [...]`), difficulty distribution, target accuracy, daily new-card caps, daily review caps, backlog carryover, fatigue/burnout spike detection (configurable threshold), and estimated study minutes/day.
- **Built-in Preset Curricula:**
  1. `kana-spiral` — Hiragana & Katakana real-word unlock spiral
  2. `core-2k-jp` — 2,000-word Japanese core vocabulary ramp
  3. `kanji-dag` — Prerequisite graph of radicals → kanji → compounds
  4. `medical-cert` — Generic high-volume medical/certification deck template

### 6.2 CLI & Interactive Web Playground

- **CLI (`mora-sim`):**
  - `mora-sim run <curriculum.yml|preset> --days 180 --target-retention 0.90 --compare sm2,leitner [--format table|json|csv]`
  - `mora-sim presets` — list built-in presets with summaries
  - `mora-sim validate <curriculum.yml>` — validate DAG acyclicity and schema
- **Web Playground (`packages/mora-sim/web`):**
  - Zero-backend Vite + TypeScript static app deployed to GitHub Pages
  - Live interactive sliders (new cards/day, target retention, accuracy, review cap, duration 30–365 days, unlock gate accuracy, scheduler toggles)
  - Smooth Canvas/SVG charts for daily review load, backlog, true retention trajectory, cumulative mastered cards, and burnout threshold band
  - Shareable URL hash state encoding + one-click CSV, JSON, and SVG export

---

## 7. Integration with `rehearse` / `rehearse-rails`

All integration points are intentionally duck-typed and optional so Mora never hard-depends on `rehearse`:

1. **Shared 21-parameter FSRS-6 weights:** `mora-sim` directly accepts the 21-float array stored by `rehearse`/`rehearse-rails` (`--weights '[...]'`).
2. **Distractor seeding:** `Mora::Kana.distractors(card.reading, count: 3)` populates multiple-choice distractors from visual/phonetic confusables.
3. **Learner-diff grading signal:** `Mora::Kana.diff(expected, actual)` returns `match?`, `mora_error_rate`, and `counts_by_kind` so apps can map exact error types (e.g., voicing miss vs. full miss) to FSRS ratings (`Again` / `Hard` / `Good` / `Easy`).
4. **Card enrichment:** `Mora::Speech::Client` attaches furigana spans, accessible pitch-accent SVG, and cached TTS audio during card ingest or background jobs.
5. **Starter recipe:** `templates/rails-rehearse-mora/` documents a complete end-to-end Rails + `rehearse-rails` + `mora-kana` + `mora-speech` integration.

---

## 8. Clean-Room & Licensing Boundary

- **License:** MIT (`SPDX-License-Identifier: MIT`) across all packages.
- **Read-only pattern inspiration:** Linguistic/NLP ideas were informed strictly read-only from architectural review without copying personal data, `.env` secrets, audio packs, or third-party corpora.
- **Zero restricted datasets:** No `kanjium_accents.txt`, no JMdict/EDRDG dumps, no UniDic binaries committed to git, and no bundled neural voice weights.
- **Synthetic test fixtures only:** All YAML/TSV/JSON test fixtures under `spec/` and `tests/` use minimal, everyday synthetic public-domain examples.
- **Attribution:** All runtime/build dependencies, font licenses (OFL-1.1), and algorithmic references (open-spaced-repetition FSRS-6) are documented in `THIRD_PARTY_NOTICES.md`.
