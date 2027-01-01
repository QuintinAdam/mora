// SPDX-License-Identifier: MIT
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  type ConfusableKind,
  type LongVowelMode,
  analyze,
  chunks,
  confusables,
  dakutenPair,
  diff,
  distractors,
  escapeHtml,
  features,
  handakutenPair,
  longVowels,
  moraCount,
  romaji,
  scriptOf,
  toHiragana,
  toKatakana,
  units,
  vowelOf,
} from "../src/index.js";

const specPath = resolve(import.meta.dirname, "../../../../spec/kana_cases.yaml");
const SPEC = parse(readFileSync(specPath, "utf8")) as {
  units: Array<{ input: string; expected: string[] }>;
  mora_count: Array<{ input: string; expected: number }>;
  to_hiragana: Array<{ input: string; expected: string }>;
  to_katakana: Array<{ input: string; expected: string }>;
  script_of: Array<{ input: string; expected: string }>;
  romaji: Array<{ input: string; mode: LongVowelMode; expected: string }>;
  dakuten_pair: Array<{ input: string; expected: string | null }>;
  handakuten_pair: Array<{ input: string; expected: string | null }>;
  vowel_of: Array<{ input: string; expected: string | null }>;
  long_vowels: Array<{ input: string; starts: number[]; pos: string[]; expected: number[] }>;
  features: Array<{ input: string; expected: Record<string, boolean> }>;
  chunks: Array<{ input: string; max_mora: number; expected: string[] }>;
  diff: Array<{
    name: string;
    expected_text: string;
    actual_text: string;
    particles?: number[];
    allow_long_vowel_variants?: boolean;
    match: boolean;
    mora_error_rate: number;
    counts_by_kind: Record<string, number>;
    ops: string[];
    html_contains?: string[];
  }>;
  confusables: Array<{
    unit: string;
    kind: ConfusableKind;
    exact?: string[];
    includes?: string[];
  }>;
  distractors: Array<{ word: string; count: number; seed: number }>;
};

describe("mora-kana shared spec parity", () => {
  it("contains at least 220 vectors", () => {
    const total =
      SPEC.units.length +
      SPEC.mora_count.length +
      SPEC.to_hiragana.length +
      SPEC.to_katakana.length +
      SPEC.script_of.length +
      SPEC.romaji.length +
      SPEC.dakuten_pair.length +
      SPEC.handakuten_pair.length +
      SPEC.vowel_of.length +
      SPEC.long_vowels.length +
      SPEC.features.length +
      SPEC.chunks.length +
      SPEC.diff.length +
      SPEC.confusables.length +
      SPEC.distractors.length;
    expect(total).toBeGreaterThanOrEqual(220);
  });

  it("passes all units vectors", () => {
    for (const tc of SPEC.units) {
      expect(units(tc.input), `units(${JSON.stringify(tc.input)})`).toEqual(tc.expected);
    }
  });

  it("passes all moraCount vectors", () => {
    for (const tc of SPEC.mora_count) {
      expect(moraCount(tc.input), `moraCount(${JSON.stringify(tc.input)})`).toBe(tc.expected);
    }
  });

  it("passes all toHiragana vectors", () => {
    for (const tc of SPEC.to_hiragana) {
      expect(toHiragana(tc.input), `toHiragana(${JSON.stringify(tc.input)})`).toBe(tc.expected);
    }
  });

  it("passes all toKatakana vectors", () => {
    for (const tc of SPEC.to_katakana) {
      expect(toKatakana(tc.input), `toKatakana(${JSON.stringify(tc.input)})`).toBe(tc.expected);
    }
  });

  it("passes all scriptOf vectors", () => {
    for (const tc of SPEC.script_of) {
      expect(scriptOf(tc.input), `scriptOf(${JSON.stringify(tc.input)})`).toBe(tc.expected);
    }
  });

  it("passes all romaji vectors", () => {
    for (const tc of SPEC.romaji) {
      expect(
        romaji(tc.input, { longVowels: tc.mode }),
        `romaji(${JSON.stringify(tc.input)}, ${tc.mode})`,
      ).toBe(tc.expected);
    }
  });

  it("passes all dakutenPair vectors", () => {
    for (const tc of SPEC.dakuten_pair) {
      expect(dakutenPair(tc.input), `dakutenPair(${JSON.stringify(tc.input)})`).toBe(tc.expected);
    }
  });

  it("passes all handakutenPair vectors", () => {
    for (const tc of SPEC.handakuten_pair) {
      expect(handakutenPair(tc.input), `handakutenPair(${JSON.stringify(tc.input)})`).toBe(
        tc.expected,
      );
    }
  });

  it("passes all vowelOf vectors", () => {
    for (const tc of SPEC.vowel_of) {
      expect(vowelOf(tc.input), `vowelOf(${JSON.stringify(tc.input)})`).toBe(tc.expected);
    }
  });

  it("passes all longVowels vectors", () => {
    for (const tc of SPEC.long_vowels) {
      expect(
        longVowels(tc.input, { starts: tc.starts, pos: tc.pos }),
        `longVowels(${JSON.stringify(tc.input)})`,
      ).toEqual(tc.expected);
    }
  });

  it("passes all features vectors", () => {
    for (const tc of SPEC.features) {
      expect(features(tc.input), `features(${JSON.stringify(tc.input)})`).toEqual(tc.expected);
    }
  });

  it("passes all chunks vectors", () => {
    for (const tc of SPEC.chunks) {
      const actual = chunks(tc.input, tc.max_mora);
      expect(actual, `chunks(${JSON.stringify(tc.input)}, ${tc.max_mora})`).toEqual(tc.expected);
      for (const ch of actual) {
        expect(["っ", "ッ", "ん", "ン", "ー"]).not.toContain(ch[0]);
      }
    }
  });

  it("passes all diff vectors", () => {
    for (const tc of SPEC.diff) {
      const res = diff(tc.expected_text, tc.actual_text, {
        particles: tc.particles ?? [],
        allowLongVowelVariants: tc.allow_long_vowel_variants ?? true,
      });

      expect(res.match, `${tc.name}: match`).toBe(tc.match);
      expect(res.moraErrorRate, `${tc.name}: moraErrorRate`).toBeCloseTo(tc.mora_error_rate, 4);
      expect(res.countsByKind, `${tc.name}: countsByKind`).toEqual(tc.counts_by_kind);
      expect(
        res.ops.map((o) => o.op),
        `${tc.name}: ops`,
      ).toEqual(tc.ops);

      const json = res.toJSON();
      expect(json.match).toBe(tc.match);
      expect(json.countsByKind).toEqual(tc.counts_by_kind);

      const html = res.toHtml();
      expect(html).toContain('<span class="mora-diff">');
      if (tc.html_contains) {
        for (const substr of tc.html_contains) {
          expect(html, `${tc.name}: html`).toContain(substr);
        }
      }
    }
  });

  it("passes all confusables vectors", () => {
    for (const tc of SPEC.confusables) {
      const actual = confusables(tc.unit, tc.kind);
      if (tc.exact) {
        expect(actual, `confusables(${tc.unit}, ${tc.kind})`).toEqual(tc.exact);
      }
      if (tc.includes) {
        for (const item of tc.includes) {
          expect(actual, `confusables(${tc.unit}, ${tc.kind})`).toContain(item);
        }
      }
    }
  });

  it("passes all distractors vectors", () => {
    for (const tc of SPEC.distractors) {
      const d1 = distractors(tc.word, { count: tc.count, seed: tc.seed });
      const d2 = distractors(tc.word, { count: tc.count, seed: tc.seed });
      expect(d1).toEqual(d2);
      if (tc.word.length === 0) {
        expect(d1).toEqual([]);
      } else {
        expect(d1).toHaveLength(tc.count);
        expect(new Set(d1).size).toBe(d1.length);
        expect(d1).not.toContain(tc.word);
      }
    }
  });

  it("supports analyze and escapeHtml", () => {
    const a = analyze("がっこう");
    expect(a.text).toBe("がっこう");
    expect(a.units).toEqual(["が", "っ", "こ", "う"]);
    expect(a.moraCount).toBe(4);
    expect(a.script).toBe("hira");
    expect(a.hiragana).toBe("がっこう");
    expect(a.katakana).toBe("ガッコウ");
    expect(a.romaji).toBe("gakkou");
    expect(a.longVowels).toEqual([3]);
    expect(a.chunks).toEqual(["がっ", "こう"]);
    expect(a.features.sokuon).toBe(true);
    expect(a.features.long).toBe(true);
    expect(a.features.dakuten).toBe(true);
    expect(Object.isFrozen(a)).toBe(true);

    expect(escapeHtml(`<script a="1" b='2'>&</script>`)).toBe(
      "&lt;script a=&quot;1&quot; b=&#39;2&#39;&gt;&amp;&lt;/script&gt;",
    );
  });
});
