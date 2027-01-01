## Summary

<!-- Briefly describe what changed and why. -->

## Affected Packages

- [ ] `mora-kana` (Ruby / TypeScript)
- [ ] `mora-speech` (Python server / Docker / Ruby SDK / TypeScript SDK)
- [ ] `mora-sim` (`@mora-jp/sim` core & CLI / Web Playground)
- [ ] `spec/` (shared parity vectors or OpenAPI contract)
- [ ] `templates/` / `skills/`
- [ ] Documentation / Wiki / CI

## Type of Change

- [ ] Bug fix
- [ ] Feature / API enhancement
- [ ] Linguistic edge case / `spec/kana_cases.yaml` vector
- [ ] Curriculum preset / `spec/fsrs6_vectors.json` update
- [ ] Documentation / Wiki update
- [ ] Build / CI / Dependency update

## Clean-Room & Contract Checklist

- [ ] Zero licensed corpora added (no `kanjium_accents.txt`, JMdict, EDRDG, or proprietary lexicons)
- [ ] Zero bundled audio weights, `.wav`/`.mp3` files, `.env` secrets, or personal paths
- [ ] `SPDX-License-Identifier: MIT` header included on all new source files
- [ ] Cross-language parity preserved (`spec/kana_cases.yaml`, `spec/speech-v1.openapi.yaml`, `spec/fsrs6_vectors.json`)
- [ ] Zero new runtime dependencies added to `mora-kana`, `mora-speech` SDKs, or `@mora-jp/sim` core

## Verification

- [ ] Ruby: `rake test` (`mora-kana`) / `ruby -Ilib:test test/client_test.rb` (`mora-speech`) + `gem build`
- [ ] TypeScript: `pnpm typecheck && pnpm test && pnpm build` (affected packages)
- [ ] Python: `uv run ruff check . && uv run pytest` (`mora-speech/server`)
- [ ] Docker: image builds and `/health` returns `status: "ok"` (if server/Dockerfile changed)
- [ ] Updated relevant `README.md` / `docs/wiki/` (if user-facing)
- [ ] Screenshots attached (for Web Playground or SVG visual changes)
