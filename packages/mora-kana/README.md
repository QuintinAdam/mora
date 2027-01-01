# `mora-kana`

<p>
  <img src="../../docs/assets/badge-kana.svg" width="48" alt="mora-kana badge">
</p>

Zero-dependency Japanese kana segmentation, script conversion, Modified Hepburn romaji, morpheme-aware long-vowel detection, weighted Needleman–Wunsch learner diffing, and deterministic confusable distractor generation — published with identical contract-tested behavior in **Ruby** and **TypeScript**.

- **Ruby gem:** [`mora-kana`](./ruby/README.md) (`Mora::Kana`, Ruby `>= 3.2`)
- **TypeScript / JS:** [`@mora-jp/kana`](./ts/README.md) (ESM + CJS + `.d.ts`, Node `>= 20`)
- **Parity specification:** [`spec/kana_cases.yaml`](../../spec/kana_cases.yaml) — **308** shared vectors executed by both Minitest and Vitest.

## Key Capabilities

- **Mora segmentation (`units`, `mora_count` / `moraCount`):** Keeps `っ` (sokuon), `ん` (hatsuon), `ー` (chouon), and digraphs including modern katakana loanword combos (`ティ`, `ディ`, `ファ`, `ウェ`, `シェ`, `ジェ`, etc.) intact.
- **Script & transliteration:** `to_hiragana`/`toHiragana`, `to_katakana`/`toKatakana`, `script_of`/`scriptOf`, Modified Hepburn `romaji` (`kana` or `macron` long vowels), `dakuten_pair`/`dakutenPair`, `handakuten_pair`/`handakutenPair`, `vowel_of`/`vowelOf`.
- **Pedagogy helpers:** Morpheme/POS-aware `long_vowels`/`longVowels`, phonetic `features`, `chunks` (prevents orphan leading `っ`/`ん`/`ー`), and immutable `analyze`.
- **Learner diffing (`diff`):** Weighted Needleman–Wunsch alignment producing `match`/`substitute`/`missing`/`extra` operations, rich mistake kinds (`voicing`, `handakuten`, `bp_confusion`, `vowel_length_*`, `sokuon_*`, `hatsuon_*`, `particle_*`, `visual_confusable`, etc.), `mora_error_rate`/`moraErrorRate`, and accessible non-color-only HTML (`to_html`/`toHtml`).
- **Confusables & distractors:** Clean-room visual and phonetic `confusables` lookup plus seeded `distractors` generation.

## License

MIT — see [`LICENSE`](../../LICENSE).
