# `@mora-jp/kana` (TypeScript / JavaScript)

Zero-dependency TypeScript/JavaScript package (ESM + CJS + `.d.ts`) for Japanese mora segmentation, Modified Hepburn romaji, learner kana diffing, and deterministic confusable distractors.

Part of the [Mora Suite](https://github.com/QuintinAdam/mora) and verified against **326** shared vectors in `spec/kana_cases.yaml`.

> **Pre-publish note:** This package (`0.1.0`) is not yet published to npm; build and link locally (`pnpm build`) until the initial release.

## Installation

```bash
npm install @mora-jp/kana
# or
pnpm add @mora-jp/kana
```

## Quick Usage

```ts
import {
  units,
  moraCount,
  toHiragana,
  toKatakana,
  scriptOf,
  romaji,
  dakutenPair,
  handakutenPair,
  vowelOf,
  longVowels,
  features,
  chunks,
  analyze,
  diff,
  DiffResult,
  escapeHtml,
  confusables,
  distractors,
} from "@mora-jp/kana";

units("パーティー"); // ["パ", "ー", "ティ", "ー"]
moraCount("がっこう"); // 4
toHiragana("コンピューター"); // "こんぴゅーたー"
toKatakana("さくら"); // "サクラ"
scriptOf("コーヒー"); // "kata"
romaji("とうきょう", { longVowels: "macron" }); // "tōkyō"

dakutenPair("か"); // "が"
handakutenPair("は"); // "ぱ"
vowelOf("きゃ"); // "あ"
longVowels("おおきい"); // [1, 3]
features("がっこう"); // { sokuon: true, yoon: false, long: true, dakuten: true, handakuten: false, n: false }
chunks("がっこう", 2); // ["がっ", "こう"]
analyze("がっこう"); // immutable KanaAnalysis object

// Weighted Needleman-Wunsch learner diff (returns an immutable DiffResult)
const result: DiffResult = diff("がっこう", "かこう", {
  particles: [],
  allowLongVowelVariants: true,
});
result.match;         // false
result.moraErrorRate; // 0.3875
result.countsByKind;  // { voicing: 1, sokuon_dropped: 1 }
result.toJSON();      // plain object
result.toHtml();      // accessible <span class="mora-diff">...</span> HTML

// HTML escaping helper used by DiffResult#toHtml
escapeHtml("<script>"); // "&lt;script&gt;"

// Confusables (kinds: "visual" | "voicing" | "handakuten" | "bp" | "phonetic" | "all") & deterministic distractors
confusables("シ", "visual");
confusables("ば", "bp"); // ["ぱ"]
distractors("はし", { count: 3, seed: 42 });
```

## Development & Tests

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

## License

MIT — see [`LICENSE`](./LICENSE).
