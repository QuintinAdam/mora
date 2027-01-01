// SPDX-License-Identifier: MIT

import {
  type ConfusableKind,
  type DistractorOptions,
  generateDistractors,
  lookupConfusables,
} from "./confusables.js";
import {
  type DiffJSON,
  type DiffMistakeKind,
  type DiffOp,
  type DiffOpType,
  type DiffOptions,
  DiffResult,
  computeDiff,
  escapeHtml,
} from "./diff.js";
import { type LongVowelMode, transliterate } from "./romaji.js";
import {
  CHOUON,
  DAKUTEN_CHARS,
  DAKUTEN_PAIRS,
  GODAN_U_POS_PATTERNS,
  HANDAKUTEN_CHARS,
  HANDAKUTEN_PAIRS,
  HATSUON,
  I_ADJ_POS_PATTERNS,
  LONG_VOWEL_FOLLOWERS,
  SOKUON,
  SPECIAL_DEPENDENT,
  type ScriptKind,
  type VowelKana,
  scriptOf as tableScriptOf,
  segmentUnits,
  toHiragana as tableToHiragana,
  toKatakana as tableToKatakana,
  vowelOf as tableVowelOf,
} from "./tables.js";

export type {
  ConfusableKind,
  DiffJSON,
  DiffMistakeKind,
  DiffOp,
  DiffOpType,
  DiffOptions,
  DistractorOptions,
  LongVowelMode,
  ScriptKind,
  VowelKana,
};
export { DiffResult, escapeHtml };

export interface LongVowelOptions {
  starts?: number[];
  pos?: string[];
}

export interface KanaFeatures {
  readonly sokuon: boolean;
  readonly yoon: boolean;
  readonly long: boolean;
  readonly dakuten: boolean;
  readonly handakuten: boolean;
  readonly n: boolean;
}

export interface KanaAnalysis {
  readonly text: string;
  readonly units: readonly string[];
  readonly moraCount: number;
  readonly script: ScriptKind;
  readonly hiragana: string;
  readonly katakana: string;
  readonly romaji: string;
  readonly longVowels: readonly number[];
  readonly features: KanaFeatures;
  readonly chunks: readonly string[];
}

export function units(text: string): string[] {
  return segmentUnits(text);
}

export function moraCount(text: string): number {
  return segmentUnits(text).length;
}

export function toHiragana(text: string): string {
  return tableToHiragana(text);
}

export function toKatakana(text: string): string {
  return tableToKatakana(text);
}

export function romaji(text: string, options: { longVowels?: LongVowelMode } = {}): string {
  return transliterate(text, options.longVowels === undefined ? "kana" : options.longVowels);
}

export function scriptOf(text: string): ScriptKind {
  return tableScriptOf(text);
}

export function dakutenPair(char: string): string | null {
  if (!char) return null;
  return DAKUTEN_PAIRS[char] ?? null;
}

export function handakutenPair(char: string): string | null {
  if (!char) return null;
  return HANDAKUTEN_PAIRS[char] ?? null;
}

export function vowelOf(unit: string): VowelKana | null {
  return tableVowelOf(unit);
}

export function longVowels(text: string, options: LongVowelOptions = {}): number[] {
  let normStarts = (options.starts ?? []).map((s) => {
    if (!Number.isInteger(s) || s < 0) {
      throw new RangeError(`starts entries must be non-negative integers (got ${String(s)})`);
    }
    return s;
  });
  const normPos = options.pos ? [...options.pos] : [];
  if (normStarts.length === 0 && normPos.length > 0) {
    normStarts = [0];
  }

  const pairs = normStarts
    .map((s, idx) => ({ start: s, pos: normPos[idx] ?? "", idx }))
    .sort((a, b) => a.start - b.start || a.idx - b.idx);
  const sortedStarts = pairs.map((p) => p.start);
  const sortedPos = pairs.map((p) => p.pos);

  const unitList = segmentUnits(text);
  if (unitList.length < 2) return [];

  const boundarySet = new Set(sortedStarts.filter((idx) => idx > 0));
  const results: number[] = [];

  for (let i = 1; i < unitList.length; i += 1) {
    if (boundarySet.has(i)) continue;

    const h = tableToHiragana(unitList[i]!);
    const prevV = tableVowelOf(unitList[i - 1]!);
    if (!prevV) continue;

    let isLong = h === CHOUON ? true : LONG_VOWEL_FOLLOWERS[prevV].includes(h);
    if (!isLong) continue;

    if (normPos.length > 0 && sortedStarts.length > 0) {
      for (let idx = 0; idx < sortedStarts.length; idx += 1) {
        const s = sortedStarts[idx]!;
        const nextS = idx + 1 < sortedStarts.length ? sortedStarts[idx + 1]! : unitList.length;
        if (i >= s && i < nextS) {
          const morphEnd = nextS - 1;
          const mPos = sortedPos[idx] ?? "";
          if (i === morphEnd) {
            const skip =
              (h === "う" && GODAN_U_POS_PATTERNS.some((pat) => mPos.includes(pat))) ||
              (h === "い" && I_ADJ_POS_PATTERNS.some((pat) => mPos.includes(pat)));
            if (skip) isLong = false;
          }
          break;
        }
      }
    }

    if (isLong) results.push(i);
  }

  return results;
}

export function features(text: string): KanaFeatures {
  const unitList = segmentUnits(text);
  let hasDakuten = false;
  let hasHandakuten = false;
  for (const ch of text) {
    if (DAKUTEN_CHARS.has(ch)) hasDakuten = true;
    if (HANDAKUTEN_CHARS.has(ch)) hasHandakuten = true;
  }
  return Object.freeze({
    sokuon: unitList.some((u) => SOKUON.has(u)),
    yoon: unitList.some((u) => u.length >= 2),
    long: unitList.includes(CHOUON) || longVowels(text).length > 0,
    dakuten: hasDakuten,
    handakuten: hasHandakuten,
    n: unitList.some((u) => HATSUON.has(u)),
  });
}

export function chunks(text: string, maxMora = 2): string[] {
  if (!Number.isInteger(maxMora) || maxMora < 1) {
    throw new RangeError(`maxMora must be an integer >= 1 (got ${String(maxMora)})`);
  }

  const unitList = segmentUnits(text);
  if (unitList.length === 0) return [];

  const clusters: string[][] = [];
  for (const unit of unitList) {
    const last = clusters[clusters.length - 1];
    if (last && SPECIAL_DEPENDENT.has(unit)) {
      last.push(unit);
    } else {
      clusters.push([unit]);
    }
  }

  const packed: string[] = [];
  let current: string[] = [];
  for (const cluster of clusters) {
    if (current.length > 0 && current.length + cluster.length > maxMora) {
      packed.push(current.join(""));
      current = [...cluster];
    } else {
      current.push(...cluster);
    }
  }
  if (current.length > 0) {
    packed.push(current.join(""));
  }
  return packed;
}

export function analyze(text: string): KanaAnalysis {
  const unitList = Object.freeze(units(text));
  return Object.freeze({
    text,
    units: unitList,
    moraCount: unitList.length,
    script: scriptOf(text),
    hiragana: toHiragana(text),
    katakana: toKatakana(text),
    romaji: romaji(text),
    longVowels: Object.freeze(longVowels(text)),
    features: features(text),
    chunks: Object.freeze(chunks(text)),
  });
}

export function diff(expected: string, actual: string, options: DiffOptions = {}): DiffResult {
  return computeDiff(expected, actual, options);
}

export function confusables(unit: string, kind: ConfusableKind = "all"): string[] {
  return lookupConfusables(unit, kind);
}

export function distractors(word: string, options: DistractorOptions = {}): string[] {
  return generateDistractors(word, options);
}
