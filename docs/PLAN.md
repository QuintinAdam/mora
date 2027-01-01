# Mora Suite — Multi-Session Execution Plan

This document tracks the phased build, verification, and launch roadmap for **Mora** (`mora-kana`, `mora-speech`, `mora-sim`).

> **Status (`v0.1.0`):** Phases 0–3 are implemented in the repository (`mora-kana`, `mora-speech`, `mora-sim`, templates, skill pack, docs, media, wiki, and CI/CD workflows). Remaining post-`v0.1.0` tasks include first public registry publishes (RubyGems, npm `@mora-jp/*`, PyPI, GHCR) and optional SHA-pinning of GitHub Actions.

---

## Phase 0 — Architecture, Branding & Package Boundary RFC *(Completed — v0.1.0 Shipped)*

- [x] Verify registry availability across RubyGems, npm (`@mora-jp/*`), PyPI, GitHub, and GHCR.
- [x] Initialize clean monorepo `mora` on branch `main`.
- [x] Write [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md).
- [x] Write [`docs/BRAND_GUIDE.md`](./BRAND_GUIDE.md).
- [x] Write [`docs/PLAN.md`](./PLAN.md).
- [x] **Targets confirmed:** GitHub `QuintinAdam/mora`, package names (`@mora-jp/*` on npm, `mora-*` on RubyGems/PyPI), and `v0.1.0` build complete.

---

## Phase 1 — Parallel Package Build Sessions

Launch four focused child sessions in parallel once Phase 0 is approved:

### 1A — `mora-kana` (Ruby Gem + TypeScript Package + Shared Fixture Suite)
- Author `spec/kana_cases.yaml` with **300+ clean-room linguistic vectors** (mora segmentation, loanword combos like `ティ`/`ファ`/`ウェ`, sokuon/hatsuon/chouon, script conversion, Hepburn romaji, long-vowel boundary rules, unit-by-unit learner diffing, and confusable tables).
- Implement zero-dependency Ruby gem under `packages/mora-kana/ruby/` (`mora-kana.gemspec`, `lib/mora/kana*.rb`, Minitest suite).
- Implement zero-dependency TypeScript package under `packages/mora-kana/ts/` (`@mora-jp/kana`, ESM + CJS + `.d.ts`, Vitest suite).
- **Verification:**
  - `cd packages/mora-kana/ruby && bundle exec rake test` (or `ruby -Ilib test/kana_test.rb`)
  - `cd packages/mora-kana/ts && pnpm test && pnpm build`
- **Definition of Done:** 100% pass rate on all shared `spec/kana_cases.yaml` vectors in both Ruby and TS; structured JSON + accessible HTML diff output; visual/phonetic confusables + deterministic distractor generator.

### 1B — `mora-speech` (FastAPI/`uv` Sidecar + Docker Compose + OpenAPI + Ruby & TS SDKs)
- Author `spec/speech-v1.openapi.yaml` (OpenAPI 3.1).
- Implement Python 3.12 FastAPI/`uv` server under `packages/mora-speech/server/`:
  - `GET /health`
  - `POST /v1/tokenize` (Sudachi default, optional GiNZA, optional `pyopenjtalk`, deterministic `mock` engine)
  - `POST /v1/pitch/contour` (BYO TSV/CSV loader via `MORA_ACCENT_DICT_PATH`, *heiban/atamadaka/nakadaka/odaka* classifier, accessible SVG diagram renderer)
  - `POST /v1/tts` (VOICEVOX / AivisSpeech / deterministic `mock` WAV synth, SHA-256 cache, optional `ffmpeg` `-16 LUFS` normalization)
- Add multi-stage `Dockerfile`, `docker-compose.yml` (default mock + `--profile voicevox` / `--profile aivisspeech`), and tiny synthetic test accent fixture only.
- Implement zero-dependency Ruby (`packages/mora-speech/ruby/`) and TypeScript (`packages/mora-speech/ts/`) client SDKs.
- **Verification:**
  - `cd packages/mora-speech/server && uv run pytest`
  - `docker build packages/mora-speech/server` & live `/health`, `/v1/tokenize`, `/v1/pitch/contour`, `/v1/tts` smoke checks in mock mode
  - Ruby & TS SDK unit tests against mocked HTTP responses
- **Definition of Done:** OpenAPI spec matches live server routes; zero licensed corpora bundled; clean `docker compose up` startup.

### 1C — `mora-sim` (FSRS-6 / SM-2 / Leitner Engine + CLI + Interactive Web Playground)
- Author `spec/fsrs6_vectors.json` generated from the published FSRS-6 21-parameter formulas.
- Implement `@mora-jp/sim` under `packages/mora-sim/core/`:
  - Exact 21-parameter FSRS-6 (supporting custom weight arrays from `rehearse`), SM-2, and 5-box Leitner
  - Seeded PRNG (`mulberry32`), DAG prerequisite unlock gating, daily caps, backlog carryover, burnout spike detection
  - 4 preset curricula: `kana-spiral`, `core-2k-jp`, `kanji-dag`, `medical-cert`
  - CLI (`mora-sim run`, `mora-sim presets`, `mora-sim validate`)
- Implement zero-backend static Web Playground under `packages/mora-sim/web/` (Vite + TS + Canvas/SVG charts, live sliders, URL hash state, CSV/JSON/SVG export).
- **Verification:**
  - `cd packages/mora-sim/core && pnpm test && pnpm build`
  - CLI smoke test: `mora-sim run kana-spiral --days 180 --target-retention 0.90 --compare sm2,leitner`
  - `cd packages/mora-sim/web && pnpm build`
- **Definition of Done:** Deterministic simulations; clean CLI output; responsive zero-backend playground build ready for GitHub Pages.

### 1D — Interop & Agent Skill Pack
- Create `templates/rails-rehearse-mora/` starter recipe showing Rails + `rehearse-rails` + `mora-kana` + `mora-speech` integration (gemfile, initializer, card enrichment job, diff-to-rating helper, distractor seeding, sample controller/view).
- Create `skills/mora/SKILL.md` for AI agents building Japanese-learning or spaced-repetition applications with Mora.
- **Definition of Done:** Complete, copy-paste-ready integration recipe and crisp agent skill instructions.

---

## Phase 2 — Enhance & Adversarial Verification

### 2A — Cross-Language Parity & Edge-Case Hardening
- Expand and stress-test `spec/kana_cases.yaml` edge cases (prolonged vowels across morpheme boundaries, modern Katakana loanwords like `ジェ`, `デュ`, `ヴァ`, `ツァ`, double particles, empty/mixed/punctuation strings). Confirm 100% Ruby/TS parity.
- Verify `mora-speech` container health, Sudachi tokenization (when dictionary installed), BYO TSV/CSV malformed-line error handling, and mock TTS WAV header validity.
- Validate `mora-sim` FSRS-6 numbers directly against `py-fsrs` (`max |delta| < 1e-6` for stability, difficulty, retrievability, and scheduled intervals).
- Run Playwright headless smoke check against the built `mora-sim` web playground (sliders update charts with zero console errors).

### 2B — Independent Clean-Room, License & Security Audit
- Scan entire repo for forbidden/licensed datasets (`kanjium`, `JMdict`, `EDRDG`, `.env`, audio model weights, personal data).
- Confirm zero leakage from unrelated private projects or internal paths.
- Check SPDX license headers, dependency licenses, and accuracy of `THIRD_PARTY_NOTICES.md`.
- Validate workflow permissions (least privilege, pinned actions where appropriate).

---

## Phase 3 — Visual Assets, Promo Media, Wiki, Pages & Governance

### 3A — Brand Art & Visual Assets
- Create SVG master emblem and sub-badges (`mora-kana`, `mora-speech`, `mora-sim`) matching `BRAND_GUIDE.md`.
- Generate `docs/hero-banner.png` (`1280×640`) and `docs/og-card.png` (`1200×630`).
- Export `docs/assets/pitch-gallery.svg` (*heiban*, *atamadaka*, *nakadaka*, *odaka*), `docs/assets/architecture.svg`, and crisp `mora-sim` playground screenshots.

### 3B — Promo Video & README Preview GIF
- Produce `docs/promo/mora-demo.mp4` (~45s, 1080p):
  1. `mora-kana` catching voicing & vowel-length mistakes with instant diff highlights
  2. `mora-speech` returning furigana + SVG pitch contours + audio from one local endpoint
  3. `mora-sim` sliding target retention `0.85 → 0.95` and showing the 180-day review load curve respond live
- Export optimized `docs/promo/mora-preview.gif` (`< 8 MB`) for the README.

### 3C — README, Wiki, GitHub Pages & ChiRen-Grade Governance
- Author standout monorepo `README.md` plus per-package READMEs for `mora-kana`, `mora-speech`, and `mora-sim`.
- Author `docs/wiki/` (5 pages: *Home*, *Mora-Kana Guide & Diffing*, *Running Mora-Speech Locally & BYO Accent Dictionaries*, *Simulating Curricula with Mora-Sim*, *Pairing Mora with Rehearse-Rails*) + `.github/workflows/wiki-sync.yml`.
- Deploy `mora-sim` Interactive Playground + Suite Guide Hub via `.github/workflows/pages.yml`.
- Add full governance & CI modeled on `QuintinAdam/chiren`:
  - `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CHANGELOG.md`, `CITATION.cff`, `THIRD_PARTY_NOTICES.md`
  - `.github/CODEOWNERS`, `.github/dependabot.yml`, `.github/PULL_REQUEST_TEMPLATE.md`
  - `.github/ISSUE_TEMPLATE/` YAML forms (Bug Report, Feature Request, Linguistic Edge-Case Report, Curriculum Preset)
  - Workflows: `ci.yml` (Ruby + Node/TS + Python/`uv` + Docker build + Playwright check), `codeql.yml`, `scorecard.yml`, `links.yml`, `release.yml`, `pages.yml`, `wiki-sync.yml`

---

## Global Definition of Done

- All 3 packages pass unit, parity, contract, and build checks cleanly.
- Zero licensed corpora or personal data exist anywhere in the repo history.
- GitHub Pages hosts both the live `mora-sim` Interactive Playground and Suite Guide Hub.
- Repo matches `QuintinAdam/chiren` open-source polish across README, media, wiki, governance, and CI.
