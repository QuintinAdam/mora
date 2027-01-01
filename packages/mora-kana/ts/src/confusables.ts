// SPDX-License-Identifier: MIT

import {
  CHOUON,
  FALLBACK_HIRA,
  FALLBACK_KATA,
  HATSUON,
  LONG_VOWEL_FOLLOWERS,
  PHONETIC_EXTRA_MAP_HIRA,
  PHONETIC_EXTRA_MAP_KATA,
  SOKUON,
  SOKUON_FOLLOW_HIRA,
  SOKUON_FOLLOW_KATA,
  SPECIAL_DEPENDENT,
  VISUAL_MAP_HIRA,
  VISUAL_MAP_KATA,
  bpPairUnit,
  consonantOf,
  handakutenPairUnit,
  scriptOf,
  segmentUnits,
  toHiragana,
  voicingPairUnit,
  vowelOf,
} from "./tables.js";

export type ConfusableKind = "visual" | "voicing" | "handakuten" | "bp" | "phonetic" | "all";

const SMALL_KA_KE = new Set(["ゕ", "ゖ", "ヵ", "ヶ"]);

function utf8Bytes(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    let code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
      }
    }
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return bytes;
}

function fnv1a32(str: string): number {
  const bytes = utf8Bytes(str);
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function visualCandidates(unit: string): string[] {
  if (!unit || unit.length !== 1) return [];
  const kata = VISUAL_MAP_KATA[unit];
  if (kata) return [...kata];
  const hira = VISUAL_MAP_HIRA[unit];
  if (hira) return [...hira];
  return [];
}

function isVowelStartingUnit(unit: string): boolean {
  return consonantOf(unit) === "";
}

function voicingCandidates(unit: string): string[] {
  const pair = voicingPairUnit(unit);
  return pair ? [pair] : [];
}

function handakutenCandidates(unit: string): string[] {
  const pair = handakutenPairUnit(unit);
  return pair ? [pair] : [];
}

function bpCandidates(unit: string): string[] {
  const pair = bpPairUnit(unit);
  return pair ? [pair] : [];
}

function phoneticCandidates(unit: string): string[] {
  if (!unit) return [];
  const out: string[] = [
    ...voicingCandidates(unit),
    ...handakutenCandidates(unit),
    ...bpCandidates(unit),
    ...(PHONETIC_EXTRA_MAP_KATA[unit] ?? PHONETIC_EXTRA_MAP_HIRA[unit] ?? []),
  ];
  return dedupe(out, unit);
}

function dedupe(items: string[], exclude?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (item === exclude || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

export function lookupConfusables(unit: string, kind: ConfusableKind = "all"): string[] {
  switch (kind) {
    case "visual":
      return unit ? dedupe(visualCandidates(unit), unit) : [];
    case "voicing":
      return unit ? dedupe(voicingCandidates(unit), unit) : [];
    case "handakuten":
      return unit ? dedupe(handakutenCandidates(unit), unit) : [];
    case "bp":
      return unit ? dedupe(bpCandidates(unit), unit) : [];
    case "phonetic":
      return unit ? phoneticCandidates(unit) : [];
    case "all":
      return unit
        ? dedupe(
            [
              ...voicingCandidates(unit),
              ...handakutenCandidates(unit),
              ...bpCandidates(unit),
              ...visualCandidates(unit),
              ...phoneticCandidates(unit),
            ],
            unit,
          )
        : [];
    default:
      throw new RangeError(`Unknown confusable kind: ${String(kind)}`);
  }
}

export interface DistractorOptions {
  count?: number;
  seed?: number;
}

export function generateDistractors(word: string, options: DistractorOptions = {}): string[] {
  if (
    options.seed !== undefined &&
    (typeof options.seed !== "number" || !Number.isFinite(options.seed))
  ) {
    throw new RangeError(`seed must be a finite number (got ${String(options.seed)})`);
  }

  const count = options.count ?? 3;
  if (!word || count <= 0) return [];

  const units = segmentUnits(word);
  if (units.length === 0) return [];

  const normalizedWord = units.join("");
  const script = scriptOf(normalizedWord);
  const kata = script === "kata";
  const skipUToVu = script === "hira" && !normalizedWord.includes("ゔ");
  const candidates: string[] = [];
  const seen = new Set<string>();

  const add = (val: string | null | undefined): void => {
    if (!val || val === normalizedWord || val === word || seen.has(val)) return;
    seen.add(val);
    candidates.push(val);
  };

  // 1. Voicing / handakuten / b-p flips
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i]!;
    for (const alt of [voicingPairUnit(u), handakutenPairUnit(u), bpPairUnit(u)]) {
      if (!alt) continue;
      if (skipUToVu && u.startsWith("う") && alt.startsWith("ゔ")) continue;
      const copy = [...units];
      copy[i] = alt;
      add(copy.join(""));
    }
  }

  // 2. Visual confusables
  for (let i = 0; i < units.length; i += 1) {
    for (const alt of visualCandidates(units[i]!)) {
      const copy = [...units];
      copy[i] = alt;
      add(copy.join(""));
    }
  }

  // 3. Vowel-length shifts
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i]!;
    if (u === CHOUON) {
      const copy = [...units];
      copy.splice(i, 1);
      add(copy.join(""));
    } else if (i > 0 && vowelOf(units[i - 1]!) === toHiragana(u)) {
      const copy = [...units];
      copy.splice(i, 1);
      add(copy.join(""));
    } else if (!SPECIAL_DEPENDENT.has(u) && !SMALL_KA_KE.has(u)) {
      const v = vowelOf(u);
      const nextU = units[i + 1];
      const alreadyLengthened =
        nextU !== undefined &&
        (SPECIAL_DEPENDENT.has(nextU) ||
          (v !== null && LONG_VOWEL_FOLLOWERS[v].includes(toHiragana(nextU))));
      if (v && !alreadyLengthened) {
        const ins = kata ? CHOUON : v;
        const copy = [...units];
        copy.splice(i + 1, 0, ins);
        add(copy.join(""));
      }
    }
  }

  // 4. Sokuon / hatsuon toggles
  const sokuon = kata ? "ッ" : "っ";
  const sokuonFollow = kata ? SOKUON_FOLLOW_KATA : SOKUON_FOLLOW_HIRA;
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i]!;
    if (SOKUON.has(u) || HATSUON.has(u)) {
      const copy = [...units];
      copy.splice(i, 1);
      add(copy.join(""));
    } else if (i > 0 && sokuonFollow.has(u[0]!) && !SPECIAL_DEPENDENT.has(units[i - 1]!)) {
      const copy = [...units];
      copy.splice(i, 0, sokuon);
      add(copy.join(""));
    }
  }

  // 5. Phonetic confusables & adjacent swap
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i]!;
    for (const alt of phoneticCandidates(u)) {
      if (skipUToVu && u.startsWith("う") && alt.startsWith("ゔ")) continue;
      const copy = [...units];
      copy[i] = alt;
      add(copy.join(""));
    }
  }

  for (let i = 0; i < units.length - 1; i += 1) {
    if (units[i] === units[i + 1]) continue;
    // Avoid placing sokuon (っ/ッ) immediately before a vowel-starting unit (e.g. "がこっう")
    if (SOKUON.has(units[i]!) && i + 2 < units.length && isVowelStartingUnit(units[i + 2]!)) {
      continue;
    }
    if (SOKUON.has(units[i + 1]!) && isVowelStartingUnit(units[i]!)) {
      continue;
    }
    const copy = [...units];
    const tmp = copy[i]!;
    copy[i] = copy[i + 1]!;
    copy[i + 1] = tmp;
    add(copy.join(""));
  }

  // 6. Fallback single-mora replacements if pool is smaller than count
  if (candidates.length < count) {
    const pool = kata ? FALLBACK_KATA : FALLBACK_HIRA;
    for (const ch of pool) {
      if (candidates.length >= count + 6) break;
      const copy = [...units];
      copy[copy.length - 1] = ch;
      add(copy.join(""));
    }
  }

  const rng = mulberry32(options.seed !== undefined ? options.seed : fnv1a32(normalizedWord));
  const shuffled = [...candidates];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = tmp;
  }

  return shuffled.slice(0, count);
}
