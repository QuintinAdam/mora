# Simulating Curricula with Mora Sim

`@mora-jp/sim` is a deterministic, zero-dependency spaced-repetition curriculum workload simulator comparing **FSRS-6** (21-parameter), **SM-2**, and **Leitner** with prerequisite DAG unlock gating.

Try it immediately in the browser at the **[Mora Sim Live Playground](https://quintinadam.github.io/mora/)**, or run it from the command line with `npx @mora-jp/sim`.

> **Pre-publish note:** Before the first npm publish of `@mora-jp/sim`, run from source in `packages/mora-sim/core` (`node dist/cli.js ...`) or install from a [GitHub Release tarball](https://github.com/QuintinAdam/mora/releases).

## 1. FSRS-6 Reference Parity

The clean-room TypeScript implementation of FSRS-6 is verified against **31** deterministic reference vectors in `spec/fsrs6_vectors.json` generated from `open-spaced-repetition/py-fsrs` 6.x, achieving **`max|ΔS| = 4.974e-14`**.

## 2. Built-in Presets

| Preset ID | Summary |
| --- | --- |
| `kana-spiral` | Hiragana & Katakana real-word unlock spiral |
| `core-2k-jp` | Core 2,000 Japanese vocabulary frequency ramp |
| `kanji-dag` | Radicals → Basic Kanji → Compounds prerequisite DAG |
| `medical-cert` | Generic high-volume medical/certification exam template |

```bash
npx @mora-jp/sim presets
```

## 3. CLI Recipes

```bash
# Compare FSRS-6, SM-2, and Leitner over 180 days
npx @mora-jp/sim run kana-spiral \
  --days 180 \
  --new-per-day 15 \
  --target-retention 0.90 \
  --review-cap 200 \
  --burnout 120 \
  --compare sm2,leitner

# Export standalone chart SVG, CSV, or JSON
npx @mora-jp/sim run core-2k-jp --days 180 --format svg > workload.svg
npx @mora-jp/sim run kanji-dag --days 180 --format csv > workload.csv
npx @mora-jp/sim run kana-spiral --days 180 --format json > workload.json

# Pass custom 21-parameter FSRS-6 weights (e.g. from rehearse / rehearse-rails)
npx @mora-jp/sim run core-2k-jp \
  --weights '[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542]'
```

All runs are seeded (`--seed 42` by default) via `mulberry32`, producing bit-identical output across CLI, CI, and browser.

## 4. Custom Curriculum YAML & Validation

Author your own prerequisite DAG manifest and validate acyclicity before simulating:

```yaml
id: my-n5-deck
name: Custom N5 Foundation
description: Kana into core verbs and particles
secondsPerReview: 6
secondsPerNew: 18
defaultUnlockAccuracy: 0.85
stages:
  - id: hira-core
    name: Hiragana Core Words
    cardCount: 120
    difficulty: 0.9
  - id: particles
    name: Essential Particles
    cardCount: 40
    requires: [hira-core]
    difficulty: 1.0
  - id: verbs-1
    name: High-Frequency Verbs
    cardCount: 150
    requires: [hira-core, particles]
    difficulty: 1.15
```

```bash
npx @mora-jp/sim validate my-n5-deck.yml
npx @mora-jp/sim run my-n5-deck.yml --days 180 --compare sm2,leitner
```

## 5. Sharing Scenarios from the Web Playground

In the Web Playground, every slider change, preset, scheduler toggle, and custom 21-parameter weight array encodes into the URL hash for one-click team sharing, alongside instant CSV, JSON, and SVG downloads.
