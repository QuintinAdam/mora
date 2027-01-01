# `@mora-jp/sim`

Deterministic spaced-repetition curriculum workload simulator and CLI comparing **FSRS-6** (21-parameter), **SM-2**, and **Leitner** schedulers with prerequisite DAG unlock gating.

Part of the [Mora Suite](https://github.com/QuintinAdam/mora) (MIT license, zero runtime dependencies). Verified against **31** reference vectors in `spec/fsrs6_vectors.json` (`max|ΔS| = 4.974e-14` vs `open-spaced-repetition/py-fsrs` 6.x).

## Install

```bash
npm install @mora-jp/sim
# or
pnpm add @mora-jp/sim
```

## CLI Usage

```bash
# List built-in preset curricula
mora-sim presets

# Compare FSRS-6 vs SM-2 and Leitner on the kana unlock spiral
mora-sim run kana-spiral --days 180 --target-retention 0.90 --compare sm2,leitner

# Export CSV, JSON, or standalone SVG chart
mora-sim run core-2k-jp --days 180 --format svg > workload.svg
mora-sim run kanji-dag --days 180 --format csv > workload.csv

# Use custom 21-parameter FSRS-6 weights (e.g. exported from rehearse / rehearse-rails)
mora-sim run kana-spiral --weights '[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542]'

# Validate a custom curriculum YAML/JSON manifest and DAG acyclicity
mora-sim validate my-curriculum.yml
```

## Library Usage

```ts
import { compareAlgorithms, getPreset, reviewCard, createFsrs6Card } from "@mora-jp/sim";

const curriculum = getPreset("kana-spiral")!;
const comparison = compareAlgorithms(curriculum, ["fsrs6", "sm2", "leitner"], {
  days: 180,
  newPerDay: 15,
  targetRetention: 0.9,
  burnoutThreshold: 120,
  seed: 42,
});

console.log(comparison.results.fsrs6?.kpis);

const next = reviewCard(createFsrs6Card("card-1"), 3, 0, 0.9);
console.log(next.interval, next.card.stability);
```

## Built-in Presets

- `kana-spiral` — Hiragana & Katakana real-word unlock spiral
- `core-2k-jp` — Core 2,000 Japanese vocabulary frequency ramp
- `kanji-dag` — Radicals → Basic Kanji → Compounds prerequisite DAG
- `medical-cert` — Generic high-volume medical/certification exam template

## Development & Tests

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

## License

MIT — see [LICENSE](./LICENSE).
