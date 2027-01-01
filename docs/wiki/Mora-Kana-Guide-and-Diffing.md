# Mora Kana Guide and Diffing

`mora-kana` is implemented identically in **Ruby** (`Mora::Kana`, zero runtime deps) and **TypeScript** (`@mora-jp/kana`, zero runtime deps). Every behavioral invariant is verified against **326** shared vectors in `spec/kana_cases.yaml`.

## 1. Mora Segmentation

`units(text)` segments Japanese strings into rhythmic timing units (*morae*) rather than raw Unicode code points:

- Keeps small attaching kana bound to their base character: `きゃ`, `しゅ`, `ちょ`, `ふぁ`, `ティ`, `ディ`, `ウェ`, `シェ`, `ジェ`.
- Preserves special single-mora timing characters as distinct units: `っ`/`ッ` (sokuon), `ん`/`ン` (hatsuon), and `ー` (chouon).

```ruby
Mora::Kana.units("パーティー") # => ["パ", "ー", "ティ", "ー"]
Mora::Kana.mora_count("がっこう") # => 4
```

```ts
import { units, moraCount } from "@mora-jp/kana";
units("パーティー"); // ["パ", "ー", "ティ", "ー"]
moraCount("がっこう"); // 4
```

## 2. Long-Vowel Detection with Morpheme Awareness

`long_vowels` / `longVowels` detects intra-word long-vowel sequences (`ー`, or matching vowel followers such as `おう`/`おお`/`えい`/`いい`/`うう`/`ああ`) and supports optional `starts` and `pos` hints from a tokenizer like `mora-speech`:

- Never merges a long vowel across morpheme boundaries listed in `starts`.
- Avoids misclassifying trailing godan-u verb endings (`う`) or i-adjective endings (`い`) as long vowels when `pos` marks the morpheme accordingly.

## 3. Pedagogical Chunking

`chunks(text, max_mora: 2)` (Ruby) / `chunks(text, maxMora = 2)` (TS) groups morae into learner-friendly chunks while keeping dependent specials (`っ`, `ん`, `ー`) attached to the preceding base mora so chunks never start with an orphan timing mark.

## 4. Weighted Needleman–Wunsch Learner Diffing

`diff(expected, actual, ...)` computes a global alignment over segmented mora units with pedagogically tuned substitution costs:

| Comparison | Cost | Example |
| --- | --- | --- |
| Exact match / allowed particle (`は→ワ`, `へ→エ`, `を→オ`) / allowed long-vowel variant (`ー`/`う`/`お`) | `0.0` | `おう` vs `おお` |
| Voicing, handakuten, or `b/p` confusion pair | `0.55` | `か↔が`, `は↔ぱ`, `ば↔ぱ` |
| Visual confusable or shared consonant/vowel | `0.75` | `シ↔ツ`, `ぬ↔め`, `ソ↔ン` |
| General substitution or gap (missing/extra) | `1.0` | `っ` dropped, extra mora |

### Mistake Taxonomy (`kind`)

- `voicing` (`か↔が`, `さ↔ざ`, `た↔だ`, `は↔ば`, `う↔ゔ`)
- `handakuten` (`は↔ぱ`)
- `bp_confusion` (`ば↔ぱ`)
- `vowel_length_shortened`, `vowel_length_added`, `vowel_length_confused`
- `sokuon_dropped`, `sokuon_added`
- `hatsuon_dropped`, `hatsuon_added`
- `particle_dropped`, `particle_misread`
- `visual_confusable` (`ぬ/め`, `わ/れ/ね`, `シ/ツ`, `ソ/ン`, etc.)
- `substitution`, `mora_dropped`, `mora_added`

### Accessible HTML Output

`to_html` / `toHtml` outputs an outer `<span class="mora-diff">` wrapper containing `<span class="mora-diff-op ...">` elements annotated with `data-op`, `data-kind`, `data-expected`, and `aria-label` so UIs never rely on color alone. Pair with the Washi Light / Sumi Dark styles in `templates/rails-rehearse-mora/app/assets/stylesheets/mora_diff.css` (dotted/double/wavy underlines, `[ ]` missing marker, strikethrough extra marker).

## 5. Confusables & Deterministic Distractors

- `confusables(unit, kind: :all)` filters ranked candidates by `visual`, `voicing`, `handakuten`, `phonetic`, or `all`.
- `distractors(word, count: 3, seed: nil)` deterministically synthesizes plausible multiple-choice distractors (voicing flips, vowel-length shifts, sokuon toggles, visual lookalikes). Pass a stable `seed` (such as a card ID) for reproducible quizzes.
