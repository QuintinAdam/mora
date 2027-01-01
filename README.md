<div align="center">

<img src="docs/hero-banner.png" alt="Mora Suite — Japanese modernist banner showing mora-kana, mora-speech, and mora-sim" width="100%">

# Mora (拍)

**Clean-room open-source Japanese kana, pitch-accent/speech, and FSRS-6 curriculum simulation suite.**

<p>
  <a href="https://github.com/QuintinAdam/mora/actions/workflows/ci.yml"><img src="https://github.com/QuintinAdam/mora/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/QuintinAdam/mora/actions/workflows/pages.yml"><img src="https://github.com/QuintinAdam/mora/actions/workflows/pages.yml/badge.svg" alt="Pages"></a>
  <a href="https://github.com/QuintinAdam/mora/actions/workflows/codeql.yml"><img src="https://github.com/QuintinAdam/mora/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
  <a href="https://securityscorecards.dev/viewer/?uri=github.com/QuintinAdam/mora"><img src="https://api.securityscorecards.dev/projects/github.com/QuintinAdam/mora/badge" alt="OpenSSF Scorecard"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-C83E2B.svg" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Ruby-%3E%3D%203.2-C83E2B.svg" alt="Ruby >= 3.2">
  <img src="https://img.shields.io/badge/Node-%3E%3D%2020-3B7A57.svg" alt="Node >= 20">
  <img src="https://img.shields.io/badge/Python-3.12-24406A.svg" alt="Python 3.12">
</p>

<p>
  <a href="https://quintinadam.github.io/mora/"><strong>Live Simulator Playground</strong></a> ·
  <a href="https://github.com/QuintinAdam/mora/wiki"><strong>Wiki</strong></a> ·
  <a href="#quickstart"><strong>Quickstart</strong></a> ·
  <a href="#packages"><strong>Packages</strong></a> ·
  <a href="#pairing-with-rehearse-rails"><strong>Rehearse-Rails Interop</strong></a>
</p>

</div>

---

<div align="center">

<a href="docs/promo/mora-demo.mp4">
  <img src="docs/promo/mora-preview.gif" alt="Mora Suite preview — mora-kana diffing, mora-speech pitch SVG and TTS, and mora-sim live FSRS-6 sliders" width="900">
</a>

<sub>Preview loop — <a href="docs/promo/mora-demo.mp4">watch the full 45s demo video (<code>docs/promo/mora-demo.mp4</code>)</a>.</sub>

</div>

---

**Mora** (**拍** / モーラ — the rhythmic timing unit of spoken Japanese) brings together three independently publishable, contract-tested open-source packages for developers building Japanese-learning apps, linguistic tools, and spaced-repetition curricula:

- **Contract-first parity:** Shared fixtures under [`spec/`](./spec) verify **326** kana/diff/confusable vectors across Ruby and TypeScript, an **OpenAPI 3.1** sidecar contract, and **31** FSRS-6 reference vectors (`max|ΔS| = 4.974e-14` vs unrounded `py-fsrs` 6.x; `3.891e-9` vs 8-decimal JSON).
- **Zero-dependency cores:** `mora-kana` (Ruby & TS), `mora-speech` client SDKs (Ruby & TS), and `@mora-jp/sim` ship zero runtime dependencies.
- **Clean-room & BYO-data:** Zero licensed corpora (`kanjium_accents.txt`, JMdict, EDRDG), zero bundled neural voice weights, and zero telemetry.

---

## Packages

| <div align="center"><img src="docs/assets/badge-kana.svg" width="52" alt="mora-kana badge"><br>**[`mora-kana`](./packages/mora-kana/README.md)**</div> | <div align="center"><img src="docs/assets/badge-speech.svg" width="52" alt="mora-speech badge"><br>**[`mora-speech`](./packages/mora-speech/README.md)**</div> | <div align="center"><img src="docs/assets/badge-sim.svg" width="52" alt="mora-sim badge"><br>**[`mora-sim`](./packages/mora-sim/README.md)**</div> |
| :--- | :--- | :--- |
| Zero-dependency mora segmentation (incl. katakana loanword combos), script conversion, Modified Hepburn romaji, morpheme-aware long-vowel detection, weighted Needleman–Wunsch learner diffing, accessible HTML markup, and deterministic confusable distractors. | Containerized FastAPI sidecar (`GET /health`, `POST /v1/tokenize`, `POST /v1/pitch/contour`, `POST /v1/tts`) with Sudachi/mock NLP, Bring-Your-Own TSV/CSV pitch-accent lookup, themeable accessible SVG pitch contours, SHA-256 cached TTS (mock / VOICEVOX / AivisSpeech), and zero-dependency client SDKs. | Deterministic seeded curriculum workload simulator & CLI comparing **FSRS-6** (21-param), **SM-2**, and **Leitner** with prerequisite DAG unlock gating, daily caps, backlog carryover, burnout spikes, and a zero-backend interactive web playground. |
| **RubyGems:** `mora-kana`<br>**npm:** `@mora-jp/kana`<br>**Spec:** [`spec/kana_cases.yaml`](./spec/kana_cases.yaml) (**326** vectors) | **PyPI:** `mora-speech`<br>**Docker:** `ghcr.io/quintinadam/mora-speech`<br>**RubyGems:** `mora-speech` · **npm:** `@mora-jp/speech`<br>**Spec:** [`spec/speech-v1.openapi.yaml`](./spec/speech-v1.openapi.yaml) | **npm:** `@mora-jp/sim` (CLI `mora-sim`)<br>**Web:** [quintinadam.github.io/mora](https://quintinadam.github.io/mora/)<br>**Spec:** [`spec/fsrs6_vectors.json`](./spec/fsrs6_vectors.json) (**31** vectors, `max\|ΔS\| = 4.974e-14`) |
| [Ruby README](./packages/mora-kana/ruby/README.md) · [TS README](./packages/mora-kana/ts/README.md) | [Server README](./packages/mora-speech/server/README.md) · [Ruby SDK](./packages/mora-speech/ruby/README.md) · [TS SDK](./packages/mora-speech/ts/README.md) | [Core / CLI README](./packages/mora-sim/core/README.md) · [Web Playground](./packages/mora-sim/web/README.md) |

---

## Quickstart

> **Pre-publish note:** Before the first registry publish to RubyGems, npm (`@mora-jp/*`), PyPI, and GHCR, install packages from source in this monorepo or from [GitHub Release artifacts](https://github.com/QuintinAdam/mora/releases).

### 1. Ruby — `mora-kana`

```ruby
require "mora/kana"

Mora::Kana.units("パーティー")
# => ["パ", "ー", "ティ", "ー"]

Mora::Kana.romaji("とうきょう", long_vowels: :macron)
# => "tōkyō"

diff = Mora::Kana.diff("がっこう", "かこう")
diff.match?            # => false
diff.mora_error_rate   # => 0.3875
diff.counts_by_kind    # => { "voicing" => 1, "sokuon_dropped" => 1 }
diff.to_html           # => <span class="mora-diff"> wrapping <span class="mora-diff-op ..."> spans

Mora::Kana.distractors("はし", count: 3, seed: 42)
# => deterministic voicing/length/visual distractors for quiz UIs
```

### 2. TypeScript — `@mora-jp/kana`

```ts
import { units, romaji, diff, distractors } from "@mora-jp/kana";

units("パーティー"); // ["パ", "ー", "ティ", "ー"]
romaji("とうきょう", { longVowels: "macron" }); // "tōkyō"

const result = diff("がっこう", "かこう");
result.match;         // false
result.moraErrorRate; // 0.3875
result.countsByKind;  // { voicing: 1, sokuon_dropped: 1 }
result.toHtml();      // <span class="mora-diff"> wrapping <span class="mora-diff-op ..."> spans

distractors("はし", { count: 3, seed: 42 });
```

### 3. Sidecar Service — `mora-speech` (Docker Compose)

```bash
cd packages/mora-speech/server

# Default mode: Sudachi NLP + deterministic contoured mock WAV TTS (zero external models)
docker compose up --build

# Optional: attach local VOICEVOX or AivisSpeech engine
docker compose --profile voicevox up
# docker compose --profile aivisspeech up

# Optional: mount your own UTF-8 TSV/CSV accent dictionary (read-only)
MORA_ACCENT_DICT_DIR=/path/to/dict_dir MORA_ACCENT_DICT_FILE=your_accents.tsv docker compose up
```

Verify the live sidecar:

```bash
curl -s http://localhost:8000/health | jq .
curl -s -X POST http://localhost:8000/v1/pitch/contour \
  -H 'Content-Type: application/json' \
  -d '{"surface":"箸","reading":"はし","accent":1,"particle":"が","theme":"light"}' | jq -r .pattern
# => atamadaka
```

### 4. Curriculum Simulator CLI — `mora-sim`

```bash
# List built-in presets (kana-spiral, core-2k-jp, kanji-dag, medical-cert)
npx @mora-jp/sim presets

# Compare FSRS-6 vs SM-2 and Leitner over 180 days
npx @mora-jp/sim run kana-spiral --days 180 --target-retention 0.90 --compare sm2,leitner

# Export CSV, JSON, or a standalone SVG chart
npx @mora-jp/sim run core-2k-jp --days 180 --format svg > workload.svg

# Pass custom 21-parameter FSRS-6 weights exported from rehearse / rehearse-rails
npx @mora-jp/sim run kanji-dag --days 180 \
  --weights '[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542]'
```

---

## Interface & Visual Gallery

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/sim-playground-light.png" alt="Mora Sim Web Playground in Washi Light theme" width="100%">
      <p align="center"><sub><strong>Mora Sim Playground — Washi Light</strong> · FSRS-6 vs SM-2 vs Leitner, burnout band &amp; custom DAG YAML</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/sim-playground-dark.png" alt="Mora Sim Web Playground in Sumi Dark theme" width="100%">
      <p align="center"><sub><strong>Mora Sim Playground — Sumi Dark</strong> · live sliders, URL hash sharing &amp; CSV/JSON/SVG export</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="docs/screenshots/suite-hub-kana-diff.png" alt="Mora Suite Hub showing interactive mora-kana learner diff preview" width="100%">
      <p align="center"><sub><strong>Mora Suite Hub</strong> · non-color-only <code>mora-kana</code> diffing paired with copy-paste quickstarts</sub></p>
    </td>
  </tr>
</table>

### Pitch-Accent SVG Contours

<p align="center">
  <img src="docs/assets/pitch-gallery.svg" alt="Accessible pitch-accent SVG gallery showing heiban, atamadaka, nakadaka, and odaka patterns" width="100%">
</p>

### Suite Architecture

<p align="center">
  <img src="docs/assets/architecture.svg" alt="Mora Suite architecture diagram showing client SDKs, Ruby/Rails backend, mora-speech FastAPI sidecar, and shared spec contracts" width="100%">
</p>

See [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) and [`docs/BRAND_GUIDE.md`](./docs/BRAND_GUIDE.md) for the full design RFC and Washi/Sumi visual tokens.

---

## Clean-Room & BYO-Data Pledge

The Mora Suite is engineered for safe open-source adoption in commercial and educational projects:

- **Zero licensed corpora:** No `kanjium_accents.txt`, JMdict, EDRDG dumps, proprietary lexicons, or committed UniDic binaries appear anywhere in git, Docker images, RubyGems, npm tarballs, or PyPI wheels.
- **Bring Your Own Accent Dictionary:** Mount any UTF-8 TSV/CSV (`reading\tnucleus` or `surface\treading\tnucleus`, supporting alternate nuclei like `1,0`) via `MORA_ACCENT_DICT_PATH` (or `MORA_ACCENT_DICT_DIR` + `MORA_ACCENT_DICT_FILE` in Docker Compose).
- **Zero bundled audio weights:** `mora-speech` defaults to a pure-Python contoured `mock` WAV synthesizer; optional `voicevox` and `aivisspeech` engines run externally via Docker Compose profiles.
- **Synthetic test fixtures only:** Automated test suites rely solely on minimal, clean-room everyday examples.
- Full dependency and algorithm attributions live in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

---

## Pairing with `rehearse-rails`

Every integration point is duck-typed and optional — Mora never hard-depends on `rehearse-rails`:

1. **Answer grading & FSRS-6 signals:** Feed `Mora::Kana.diff(expected, actual)` (`match?`, `mora_error_rate`, `counts_by_kind`) into your review rating logic (`Again` / `Hard` / `Good` / `Easy`).
2. **Deterministic distractor seeding:** Call `Mora::Kana.distractors(card.reading, count: 3, seed: card.id)` for instant multiple-choice options.
3. **Async card enrichment:** Call `Mora::Speech::Client` (`#tokenize`, `#pitch_contour`, `#tts`) from ActiveJob to populate furigana spans, accessible pitch SVG, and cached audio.
4. **Shared 21-parameter FSRS-6 weights:** Pass your scheduler's 21-float weights directly into `mora-sim` to forecast review load and burnout risk.

Copy-paste Rails starter files live in [`templates/rails-rehearse-mora/`](./templates/rails-rehearse-mora/README.md), and an agent skill pack is available at [`skills/mora/SKILL.md`](./skills/mora/SKILL.md).

---

## Documentation & Community

- **GitHub Wiki:** [`Home`](https://github.com/QuintinAdam/mora/wiki) (source in [`docs/wiki/`](./docs/wiki))
  - [Mora Kana Guide & Diffing](./docs/wiki/Mora-Kana-Guide-and-Diffing.md)
  - [Running Mora Speech Locally & BYO Accent Dictionaries](./docs/wiki/Running-Mora-Speech-Locally-and-BYO-Accent-Dictionaries.md)
  - [Simulating Curricula with Mora Sim](./docs/wiki/Simulating-Curricula-with-Mora-Sim.md)
  - [Pairing Mora with Rehearse-Rails](./docs/wiki/Pairing-Mora-with-Rehearse-Rails.md)
- **Contributing:** See [`CONTRIBUTING.md`](./CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md), and [`SECURITY.md`](./SECURITY.md).
- **Changes & Citation:** See [`CHANGELOG.md`](./CHANGELOG.md) and [`CITATION.cff`](./CITATION.cff).

## License

Released under the [MIT License](./LICENSE). Copyright (c) 2027 Mora Suite Contributors.
