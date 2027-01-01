// SPDX-License-Identifier: MIT
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FSRS6_WEIGHTS,
  createFsrs6Card,
  forgettingCurve,
  fsrsDecay,
  fsrsFactor,
  initialDifficulty,
  initialStability,
  nextDifficulty,
  nextInterval,
  reviewCard,
  shortTermStability,
  forgetStability,
  recallStability,
} from "../src/fsrs6.js";
import type { Fsrs6Card, Rating } from "../src/types.js";

interface VectorDoc {
  weights: number[];
  constants: {
    decay: number;
    factor: number;
    initial_difficulty_easy_unclamped: number;
  };
  vectors: Array<{
    id: string;
    kind: "review" | "forgetting_curve" | "next_interval";
    description: string;
    input: Record<string, unknown>;
    expected: Record<string, number>;
  }>;
}

const vectorPath = resolve(import.meta.dirname, "../../../../spec/fsrs6_vectors.json");
const vectorDoc = JSON.parse(readFileSync(vectorPath, "utf8")) as VectorDoc;

function mapCard(raw: Record<string, unknown>): Fsrs6Card {
  return {
    stability: raw.stability as number | null,
    difficulty: raw.difficulty as number | null,
    reps: raw.reps as number,
    lapses: raw.lapses as number,
    lastReviewDay: raw.last_review_day as number | null,
    dueDay: raw.due_day as number,
    lastInterval: raw.last_interval as number,
  };
}

describe("FSRS-6 reference parity (spec/fsrs6_vectors.json)", () => {
  it("matches default 21 weights and derived constants", () => {
    expect(DEFAULT_FSRS6_WEIGHTS).toHaveLength(21);
    expect(DEFAULT_FSRS6_WEIGHTS).toEqual(vectorDoc.weights);
    expect(fsrsDecay()).toBeCloseTo(vectorDoc.constants.decay, 7);
    expect(fsrsFactor()).toBeCloseTo(vectorDoc.constants.factor, 7);
    expect(initialDifficulty(4, false)).toBeCloseTo(
      vectorDoc.constants.initial_difficulty_easy_unclamped,
      7,
    );
  });

  it("contains at least 25 reference vectors", () => {
    expect(vectorDoc.vectors.length).toBeGreaterThanOrEqual(25);
  });

  for (const vec of vectorDoc.vectors) {
    it(`vector ${vec.id}: ${vec.description}`, () => {
      if (vec.kind === "review") {
        const card = mapCard(vec.input.card as Record<string, unknown>);
        const rating = vec.input.rating as Rating;
        const nowDay = vec.input.now_day as number;
        const dr = vec.input.desired_retention as number;
        const res = reviewCard(card, rating, nowDay, dr, vectorDoc.weights);
        expect(res.card.stability).toBeCloseTo(vec.expected.stability, 6);
        expect(res.card.difficulty).toBeCloseTo(vec.expected.difficulty, 6);
        expect(res.retrievability).toBeCloseTo(vec.expected.retrievability, 6);
        expect(res.interval).toBe(vec.expected.interval);
        expect(res.card.lapses).toBe(vec.expected.lapses);
      } else if (vec.kind === "forgetting_curve") {
        const r = forgettingCurve(
          vec.input.elapsed_days as number,
          vec.input.stability as number,
          vectorDoc.weights,
        );
        expect(r).toBeCloseTo(vec.expected.retrievability, 6);
      } else if (vec.kind === "next_interval") {
        const ivl = nextInterval(
          vec.input.stability as number,
          vec.input.desired_retention as number,
          vectorDoc.weights,
        );
        expect(ivl).toBe(vec.expected.interval);
      }
    });
  }
});

describe("FSRS-6 properties & custom weights", () => {
  it("satisfies R(t = S, S) === 0.90", () => {
    for (const s of [1, 5, 14, 60, 365]) {
      expect(forgettingCurve(s, s)).toBeCloseTo(0.9, 10);
    }
  });

  it("initializes stability monotonically by rating", () => {
    const s1 = initialStability(1);
    const s2 = initialStability(2);
    const s3 = initialStability(3);
    const s4 = initialStability(4);
    expect(s1).toBeLessThan(s2);
    expect(s2).toBeLessThan(s3);
    expect(s3).toBeLessThan(s4);
  });

  it("applies Hard penalty and Easy bonus on recall stability", () => {
    const hard = recallStability(5, 10, 0.9, 2);
    const good = recallStability(5, 10, 0.9, 3);
    const easy = recallStability(5, 10, 0.9, 4);
    expect(hard).toBeLessThan(good);
    expect(easy).toBeGreaterThan(good);
  });

  it("keeps short-term stability non-decreasing for Hard/Good/Easy (py-fsrs 6.x)", () => {
    expect(shortTermStability(20, 2)).toBeGreaterThanOrEqual(20);
    expect(shortTermStability(20, 3)).toBeGreaterThanOrEqual(20);
    expect(shortTermStability(20, 4)).toBeGreaterThanOrEqual(20);
    expect(shortTermStability(20, 1)).toBeLessThan(20);
  });

  it("caps forget stability below current stability", () => {
    const s = 50;
    const after = forgetStability(6, s, 0.75);
    expect(after).toBeLessThan(s);
    expect(after).toBeGreaterThan(0);
  });

  it("clamps difficulty inside [1, 10]", () => {
    expect(nextDifficulty(1, 4)).toBeGreaterThanOrEqual(1);
    expect(nextDifficulty(10, 1)).toBeLessThanOrEqual(10);
  });

  it("accepts custom 21-param weights and rejects malformed arrays", () => {
    const custom = [...DEFAULT_FSRS6_WEIGHTS];
    custom[2] = 4.5; // higher Good initial stability
    const card = createFsrs6Card("custom-1");
    const res = reviewCard(card, 3, 0, 0.9, custom);
    expect(res.card.stability).toBeCloseTo(4.5, 6);
    expect(res.interval).toBeGreaterThanOrEqual(4);

    expect(() => reviewCard(card, 3, 0, 0.9, [1, 2, 3])).toThrow(/21/);
    const bad = [...DEFAULT_FSRS6_WEIGHTS];
    bad[5] = Number.NaN;
    expect(() => reviewCard(card, 3, 0, 0.9, bad)).toThrow(/index 5/);
  });
});
