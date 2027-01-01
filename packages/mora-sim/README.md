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

Verified against [`spec/fsrs6_vectors.json`](../../spec/fsrs6_vectors.json) (**31** deterministic reference vectors from `open-spaced-repetition/py-fsrs` 6.x, `max|ΔS| = 4.974e-14`).

## Built-in Presets

- `kana-spiral` — Hiragana & Katakana real-word unlock spiral
- `core-2k-jp` — Core 2,000 Japanese vocabulary frequency ramp
- `kanji-dag` — Radicals → Basic Kanji → Compounds prerequisite DAG
- `medical-cert` — Generic high-volume medical/certification deck template

## License

MIT — see [`LICENSE`](../../LICENSE).
