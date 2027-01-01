// SPDX-License-Identifier: MIT

import {
  CHOUON,
  HATSUON,
  LONG_VOWEL_FOLLOWERS,
  PARTICLE_READINGS,
  SOKUON,
  bpPairUnit,
  consonantOf,
  handakutenPairUnit,
  isVisualConfusable,
  segmentUnits,
  toHiragana,
  voicingPairUnit,
  vowelOf,
} from "./tables.js";

export type DiffOpType = "match" | "substitute" | "missing" | "extra";

export type DiffMistakeKind =
  | "voicing"
  | "handakuten"
  | "bp_confusion"
  | "vowel_length_shortened"
  | "vowel_length_added"
  | "vowel_length_confused"
  | "sokuon_dropped"
  | "sokuon_added"
  | "hatsuon_dropped"
  | "hatsuon_added"
  | "particle_dropped"
  | "particle_misread"
  | "visual_confusable"
  | "substitution"
  | "mora_dropped"
  | "mora_added";

export interface DiffOp {
  op: DiffOpType;
  expected: string | null;
  actual: string | null;
  kind: DiffMistakeKind | null;
  cost: number;
  expectedIndex: number | null;
  actualIndex: number | null;
}

export interface DiffOptions {
  particles?: number[];
  allowLongVowelVariants?: boolean;
}

export interface DiffJSON {
  expected: string;
  actual: string;
  match: boolean;
  moraErrorRate: number;
  ops: DiffOp[];
  countsByKind: Record<string, number>;
}

const VOWEL_KANA = new Set(["あ", "い", "う", "え", "お"]);

export function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export class DiffResult {
  readonly expected: string;
  readonly actual: string;
  readonly ops: readonly DiffOp[];
  readonly moraErrorRate: number;
  readonly countsByKind: Readonly<Record<string, number>>;
  readonly match: boolean;

  constructor(params: {
    expected: string;
    actual: string;
    ops: DiffOp[];
    moraErrorRate: number;
    countsByKind: Record<string, number>;
  }) {
    this.expected = params.expected;
    this.actual = params.actual;
    this.ops = Object.freeze(params.ops.map((entry) => Object.freeze({ ...entry })));
    this.moraErrorRate = params.moraErrorRate;
    this.countsByKind = Object.freeze({ ...params.countsByKind });
    this.match = this.ops.every((entry) => entry.op === "match");
    Object.freeze(this);
  }

  toJSON(): DiffJSON {
    return {
      expected: this.expected,
      actual: this.actual,
      match: this.match,
      moraErrorRate: this.moraErrorRate,
      ops: this.ops.map((op) => ({ ...op })),
      countsByKind: { ...this.countsByKind },
    };
  }

  toHtml(): string {
    const inner = this.ops
      .map((entry) => {
        const expEsc = escapeHtml(entry.expected ?? "");
        const actEsc = escapeHtml(entry.actual ?? "");
        const kindEsc = escapeHtml(entry.kind ?? "");
        switch (entry.op) {
          case "match":
            return `<span class="mora-diff-op mora-diff-match" data-op="match" aria-label="match: ${actEsc}">${actEsc}</span>`;
          case "substitute":
            return `<span class="mora-diff-op mora-diff-substitute mora-diff-${kindEsc}" data-op="substitute" data-kind="${kindEsc}" data-expected="${expEsc}" aria-label="${kindEsc}: expected ${expEsc}, got ${actEsc}">${actEsc}</span>`;
          case "missing":
            return `<span class="mora-diff-op mora-diff-missing mora-diff-${kindEsc}" data-op="missing" data-kind="${kindEsc}" data-expected="${expEsc}" aria-label="${kindEsc}: missing ${expEsc}">[ ]</span>`;
          case "extra":
            return `<span class="mora-diff-op mora-diff-extra mora-diff-${kindEsc}" data-op="extra" data-kind="${kindEsc}" aria-label="${kindEsc}: extra ${actEsc}">${actEsc}</span>`;
        }
      })
      .join("");
    return `<span class="mora-diff">${inner}</span>`;
  }
}

function isLengthenerAt(
  normUnits: string[],
  vowels: Array<string | null>,
  idx: number,
): boolean {
  if (idx < 0 || idx >= normUnits.length) return false;
  const h = normUnits[idx]!;
  if (h === CHOUON) return true;
  if (idx === 0) return false;
  const prevV = vowels[idx - 1];
  if (!prevV) return false;
  return LONG_VOWEL_FOLLOWERS[prevV as keyof typeof LONG_VOWEL_FOLLOWERS].includes(h);
}

function isLongVowelVariantPair(
  he: string,
  ha: string,
  prevEV: string | null,
  prevAV: string | null,
): boolean {
  if (he === ha) return false;
  if (prevEV === null || prevEV !== prevAV) return false;
  const followers = LONG_VOWEL_FOLLOWERS[prevEV as keyof typeof LONG_VOWEL_FOLLOWERS];
  return followers.includes(he) && followers.includes(ha);
}

type SubClassification = [number, DiffOpType, DiffMistakeKind | null];

function classifySub(
  origE: string,
  origA: string,
  normE: string,
  normA: string,
  prevEV: string | null,
  prevAV: string | null,
  ce: string | null,
  ca: string | null,
  ve: string | null,
  va: string | null,
  i: number,
  particleSet: Set<number>,
  allowLongVowelVariants: boolean,
): SubClassification {
  if (normE === normA) return [0, "match", null];

  if (particleSet.has(i)) {
    const allowed = PARTICLE_READINGS[normE];
    if (allowed && normA === allowed) return [0, "match", null];
    return [100, "substitute", "particle_misread"];
  }

  if (isLongVowelVariantPair(normE, normA, prevEV, prevAV)) {
    return allowLongVowelVariants
      ? [0, "match", null]
      : [55, "substitute", "vowel_length_confused"];
  }

  if (
    (normE === CHOUON && VOWEL_KANA.has(normA)) ||
    (normA === CHOUON && VOWEL_KANA.has(normE))
  ) {
    return [55, "substitute", "vowel_length_confused"];
  }

  if (voicingPairUnit(normE) === normA) return [55, "substitute", "voicing"];
  if (handakutenPairUnit(normE) === normA) return [55, "substitute", "handakuten"];
  if (bpPairUnit(normE) === normA) return [55, "substitute", "bp_confusion"];

  if (isVisualConfusable(origE, origA)) return [75, "substitute", "visual_confusable"];

  if ((ce !== null && ce !== "" && ce === ca) || (ve !== null && ve === va)) {
    return [75, "substitute", "substitution"];
  }

  return [100, "substitute", "substitution"];
}

function classifyMissing(
  expUnits: string[],
  expNorm: string[],
  expVowels: Array<string | null>,
  i: number,
  particleSet: Set<number>,
): DiffMistakeKind {
  if (particleSet.has(i)) return "particle_dropped";
  const u = expUnits[i]!;
  if (SOKUON.has(u)) return "sokuon_dropped";
  if (HATSUON.has(u)) return "hatsuon_dropped";
  if (isLengthenerAt(expNorm, expVowels, i)) return "vowel_length_shortened";
  return "mora_dropped";
}

function classifyExtra(
  actUnits: string[],
  actNorm: string[],
  actVowels: Array<string | null>,
  j: number,
): DiffMistakeKind {
  const u = actUnits[j]!;
  if (SOKUON.has(u)) return "sokuon_added";
  if (HATSUON.has(u)) return "hatsuon_added";
  if (isLengthenerAt(actNorm, actVowels, j)) return "vowel_length_added";
  return "mora_added";
}

export function computeDiff(
  expected: string,
  actual: string,
  options: DiffOptions = {},
): DiffResult {
  const expUnits = segmentUnits(expected);
  const actUnits = segmentUnits(actual);
  const expNorm = expUnits.map(toHiragana);
  const actNorm = actUnits.map(toHiragana);
  const expVowels = expNorm.map(vowelOf);
  const actVowels = actNorm.map(vowelOf);
  const expConsonants = expNorm.map(consonantOf);
  const actConsonants = actNorm.map(consonantOf);
  const particleSet = new Set(options.particles ?? []);
  const allowLongVowelVariants = options.allowLongVowelVariants ?? true;

  const n = expUnits.length;
  const m = actUnits.length;

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i += 1) dp[i]![0] = i * 100;
  for (let j = 1; j <= m; j += 1) dp[0]![j] = j * 100;

  const subCache: SubClassification[][] = Array.from({ length: n }, () =>
    new Array<SubClassification>(m),
  );

  for (let i = 1; i <= n; i += 1) {
    const ei = i - 1;
    const origE = expUnits[ei]!;
    const normE = expNorm[ei]!;
    const prevEV = ei > 0 ? expVowels[ei - 1]! : null;
    const ce = expConsonants[ei]!;
    const ve = expVowels[ei]!;

    for (let j = 1; j <= m; j += 1) {
      const aj = j - 1;
      const prevAV = aj > 0 ? actVowels[aj - 1]! : null;
      const subInfo = classifySub(
        origE,
        actUnits[aj]!,
        normE,
        actNorm[aj]!,
        prevEV,
        prevAV,
        ce,
        actConsonants[aj]!,
        ve,
        actVowels[aj]!,
        ei,
        particleSet,
        allowLongVowelVariants,
      );
      subCache[ei]![aj] = subInfo;
      const diag = dp[ei]![aj]! + subInfo[0];
      const up = dp[ei]![j]! + 100;
      const left = dp[i]![aj]! + 100;
      dp[i]![j] = Math.min(diag, up, left);
    }
  }

  const ops: DiffOp[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const [costCents, op, kind] = subCache[i - 1]![j - 1]!;
      const diag = dp[i - 1]![j - 1]! + costCents;
      const up = dp[i - 1]![j]! + 100;
      const left = dp[i]![j - 1]! + 100;
      if (diag <= up && diag <= left) {
        ops.push({
          op,
          expected: expUnits[i - 1]!,
          actual: actUnits[j - 1]!,
          kind,
          cost: costCents / 100,
          expectedIndex: i - 1,
          actualIndex: j - 1,
        });
        i -= 1;
        j -= 1;
        continue;
      }
    }

    if (i > 0 && (j === 0 || dp[i - 1]![j]! + 100 <= dp[i]![j - 1]! + 100)) {
      ops.push({
        op: "missing",
        expected: expUnits[i - 1]!,
        actual: null,
        kind: classifyMissing(expUnits, expNorm, expVowels, i - 1, particleSet),
        cost: 1.0,
        expectedIndex: i - 1,
        actualIndex: null,
      });
      i -= 1;
    } else {
      ops.push({
        op: "extra",
        expected: null,
        actual: actUnits[j - 1]!,
        kind: classifyExtra(actUnits, actNorm, actVowels, j - 1),
        cost: 1.0,
        expectedIndex: null,
        actualIndex: j - 1,
      });
      j -= 1;
    }
  }

  ops.reverse();

  const counts: Record<string, number> = {};
  for (const entry of ops) {
    if (entry.op === "match" || entry.kind === null) continue;
    counts[entry.kind] = (counts[entry.kind] ?? 0) + 1;
  }

  const costCents = dp[n]![m]!;
  const moraErrorRate =
    n === 0
      ? m === 0
        ? 0.0
        : m
      : Math.floor((costCents * 200 + n) / (2 * n)) / 10000;

  return new DiffResult({
    expected,
    actual,
    ops,
    moraErrorRate,
    countsByKind: counts,
  });
}
