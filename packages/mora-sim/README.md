# `mora-sim`

<p>
  <img src="../../docs/assets/badge-sim.svg" width="48" alt="mora-sim badge">
</p>

Deterministic spaced-repetition curriculum workload simulator comparing **FSRS-6** (21-parameter), **SM-2**, and **Leitner** schedulers with prerequisite DAG unlock gating, daily caps, backlog carryover, and burnout spike detection.

## Packages

| Component | Package / URL | Docs |
| --- | --- | --- |
| **Core Engine & CLI** | npm `@mora-jp/sim` (`mora-sim` binary, zero runtime deps) | [Core / CLI README](./core/README.md) |
| **Interactive Web Playground & Suite Hub** | [quintinadam.github.io/mora](https://quintinadam.github.io/mora/) (Vite + TS static app) | [Web README](./web/README.md) |

## FSRS-6 Reference Parity

Verified against [`spec/fsrs6_vectors.json`](../../spec/fsrs6_vectors.json) (**31** deterministic reference vectors from `open-spaced-repetition/py-fsrs` 6.x: `max|ΔS| = 4.974e-14` vs unrounded `py-fsrs`; `3.891e-9` against the 8-decimal-rounded values stored in `spec/fsrs6_vectors.json`).

## Simulation Notes

- Deterministic zero-fuzz scheduling with paired per-card/per-review PRNG streams (`seed` + card index + review index) so all schedulers face common random numbers.
- Default 5-box Leitner (`[1, 2, 4, 8, 16]`) caps intervals at **16 days**, below the default **21-day** mastery threshold; pass a 7-box schedule (`[1, 2, 4, 8, 16, 32, 64]`) or lower `masteredIntervalDays` to compare Leitner mastery directly.
- Pre-publish note: `@mora-jp/sim` is installed from the local repo (`packages/mora-sim/core`) until published to npm.

## Built-in Presets

- `kana-spiral` — Hiragana & Katakana real-word unlock spiral
- `core-2k-jp` — Core 2,000 Japanese vocabulary frequency ramp
- `kanji-dag` — Radicals → Basic Kanji → Compounds prerequisite DAG
- `medical-cert` — Generic high-volume medical/certification deck template

## License

MIT — see [`LICENSE`](../../LICENSE).
