# Contributing to the Mora Suite

Thank you for helping build clean-room, open-source tooling for Japanese language learners and developers! Every package in **Mora** (`mora-kana`, `mora-speech`, `mora-sim`) is designed to stay modular, contract-tested, and free of restricted datasets.

## Clean-Room Rules (Non-Negotiable)

Before opening a pull request, please confirm:

1. **Zero licensed corpora or proprietary lexicons.** Never commit `kanjium_accents.txt`, JMdict/EDRDG dumps, UniDic binaries, or scraped dictionary data. Synthetic, everyday public-domain test fixtures only.
2. **Zero bundled voice weights or audio packs.** Do not commit `.wav`, `.mp3`, or neural TTS model weights. Users supply optional external engines (VOICEVOX, AivisSpeech) at runtime via Docker Compose profiles.
3. **Zero secrets or personal data.** Never commit `.env` files, API tokens, or local absolute paths.
4. **SPDX license headers.** Add `SPDX-License-Identifier: MIT` to new source files.
5. **Contract parity.** Behavioral changes in `mora-kana` must keep Ruby and TypeScript passing against [`spec/kana_cases.yaml`](./spec/kana_cases.yaml). Changes to `mora-speech` must stay aligned with [`spec/speech-v1.openapi.yaml`](./spec/speech-v1.openapi.yaml). Changes to FSRS-6 in `mora-sim` must pass [`spec/fsrs6_vectors.json`](./spec/fsrs6_vectors.json).

## Local Development & Verification

### `mora-kana` (Ruby & TypeScript)

```bash
# Ruby gem (zero runtime dependencies, Ruby >= 3.2)
cd packages/mora-kana/ruby
rake test
gem build mora-kana.gemspec && rm -f mora-kana-*.gem

# TypeScript package (zero runtime dependencies, Node >= 20, pnpm)
cd packages/mora-kana/ts
pnpm install --frozen-lockfile
pnpm typecheck && pnpm test && pnpm build
```

### `mora-speech` (Python Sidecar + Ruby & TypeScript SDKs)

```bash
# FastAPI server (Python 3.12 + uv)
cd packages/mora-speech/server
uv sync --frozen --extra dev
uv run ruff check .
uv run pytest

# Optional Docker smoke check (mock engines, no external models required)
docker build -t mora-speech:dev .
docker run --rm -d --name mora-speech-dev -e MORA_NLP_ENGINE=mock -e MORA_TTS_ENGINE=mock -p 127.0.0.1:8000:8000 mora-speech:dev
curl -sf http://127.0.0.1:8000/health
docker stop mora-speech-dev

# Ruby SDK (zero runtime dependencies)
cd packages/mora-speech/ruby
ruby -Ilib:test test/client_test.rb
gem build mora-speech.gemspec && rm -f mora-speech-*.gem

# TypeScript SDK (zero runtime dependencies)
cd packages/mora-speech/ts
pnpm install --frozen-lockfile
pnpm typecheck && pnpm test && pnpm build
```

### `mora-sim` (Core Engine/CLI & Web Playground)

```bash
# Core engine & CLI (@mora-jp/sim)
cd packages/mora-sim/core
pnpm install --frozen-lockfile
pnpm typecheck && pnpm test && pnpm build

# Web Playground & Suite Hub (Vite + TypeScript)
cd packages/mora-sim/web
pnpm install --frozen-lockfile
pnpm typecheck && pnpm build
```

## Pull Request Process

1. Create a focused branch (`feat/...`, `fix/...`, `docs/...`, `spec/...`).
2. Update the shared spec fixtures (`spec/`) when changing cross-language behavior, adding a new linguistic edge case, or introducing a curriculum preset.
3. Run the relevant test suites above and make sure CI stays green.
4. Keep documentation (`README.md`, per-package `README.md`, and `docs/wiki/`) in sync with user-facing changes.
5. Note that all code is contributed under the [MIT License](./LICENSE).

## Helpful Issue Templates

- **Bug Report** — reproducible failures in any package or SDK.
- **Feature Request** — API additions, integrations, or UX enhancements.
- **Linguistic Edge Case** — kana segmentation, loanword combos, long-vowel morpheme rules, Hepburn romaji, learner diffs, or pitch-accent rendering.
- **Curriculum Preset** — proposals for new built-in `mora-sim` prerequisite DAG presets.
