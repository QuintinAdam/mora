// SPDX-License-Identifier: MIT
import type { Fsrs6Card, Fsrs6ReviewResult, Rating } from "./types.js";

/**
 * Default 21-parameter FSRS-6 weights matching open-spaced-repetition/py-fsrs 6.x.
 */
export const DEFAULT_FSRS6_WEIGHTS: readonly number[] = Object.freeze([
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666,
  0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658,
  0.1542,
]);

export const FSRS6_S_MIN = 0.001;
export const FSRS6_S_MAX = 36500;
export const FSRS6_D_MIN = 1;
export const FSRS6_D_MAX = 10;

function assertRating(rating: number): asserts rating is Rating {
  if (!Number.isInteger(rating) || rating < 1 || rating > 4) {
    throw new RangeError(`Rating must be an integer in 1..4, got ${String(rating)}.`);
  }
}

function assertFiniteNumber(value: number, name: string): void {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number, got ${String(value)}.`);
  }
}

export function assertWeights(weights: readonly number[]): void {
  if (!Array.isArray(weights) || weights.length !== 21) {
    throw new Error(
      `FSRS-6 requires exactly 21 numeric weights, got ${Array.isArray(weights) ? weights.length : typeof weights}.`,
    );
  }
  for (let i = 0; i < 21; i++) {
    const v = weights[i];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      throw new Error(`Invalid FSRS-6 weight at index ${i}: ${String(v)}.`);
    }
  }
  for (let i = 0; i < 4; i++) {
    if (weights[i] <= 0) {
      throw new RangeError(`FSRS-6 initial stability weight w[${i}] must be > 0, got ${weights[i]}.`);
    }
  }
  if (weights[20] <= 0) {
    throw new RangeError(`FSRS-6 decay weight w[20] must be > 0, got ${weights[20]}.`);
  }
}

function ensureWeights(weights: readonly number[]): void {
  if (weights !== DEFAULT_FSRS6_WEIGHTS) {
    assertWeights(weights);
  }
}

export function clampDifficulty(d: number): number {
  assertFiniteNumber(d, "difficulty");
  return Math.min(Math.max(d, FSRS6_D_MIN), FSRS6_D_MAX);
}

export function clampStability(s: number): number {
  assertFiniteNumber(s, "stability");
  return Math.min(Math.max(s, FSRS6_S_MIN), FSRS6_S_MAX);
}

/**
 * Decay exponent derived from w[20]: decay = -w[20].
 */
export function fsrsDecay(weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS): number {
  ensureWeights(weights);
  return -weights[20];
}

/**
 * Scaling factor derived from decay such that R(t = S, S) = 0.90 exactly.
 */
export function fsrsFactor(weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS): number {
  const decay = fsrsDecay(weights);
  return Math.pow(0.9, 1 / decay) - 1;
}

/**
 * FSRS-6 power-law forgetting curve returning retrievability R in (0, 1].
 */
export function forgettingCurve(
  elapsedDays: number,
  stability: number,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
): number {
  assertFiniteNumber(elapsedDays, "elapsedDays");
  assertFiniteNumber(stability, "stability");
  ensureWeights(weights);
  if (elapsedDays <= 0) return 1;
  const s = Math.max(stability, FSRS6_S_MIN);
  const decay = -weights[20];
  const factor = Math.pow(0.9, 1 / decay) - 1;
  return Math.pow(1 + factor * (elapsedDays / s), decay);
}

/**
 * Initial memory stability S_0(G) for the first review rating (1..4).
 */
export function initialStability(
  rating: Rating,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
): number {
  assertRating(rating);
  ensureWeights(weights);
  return clampStability(weights[rating - 1]);
}

/**
 * Initial card difficulty D_0(G). Set clamp=false when computing the mean-reversion anchor.
 */
export function initialDifficulty(
  rating: Rating,
  clamp = true,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
): number {
  assertRating(rating);
  ensureWeights(weights);
  const raw = weights[4] - Math.exp(weights[5] * (rating - 1)) + 1;
  return clamp ? clampDifficulty(raw) : raw;
}

/**
 * Updated difficulty with linear damping and mean reversion toward D_0(Easy, un-clamped).
 */
export function nextDifficulty(
  d: number,
  rating: Rating,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
): number {
  assertFiniteNumber(d, "difficulty");
  assertRating(rating);
  ensureWeights(weights);
  const deltaD = -weights[6] * (rating - 3);
  const damped = d + (deltaD * (10 - d)) / 9;
  const initEasy = initialDifficulty(4, false, weights);
  const reverted = weights[7] * initEasy + (1 - weights[7]) * damped;
  return clampDifficulty(reverted);
}

/**
 * Same-day (short-term) stability update using w[17], w[18], w[19].
 */
export function shortTermStability(
  s: number,
  rating: Rating,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
): number {
  assertFiniteNumber(s, "stability");
  assertRating(rating);
  ensureWeights(weights);
  const safeS = Math.max(s, FSRS6_S_MIN);
  let increase =
    Math.exp(weights[17] * (rating - 3 + weights[18])) *
    Math.pow(safeS, -weights[19]);
  if (rating >= 2) {
    increase = Math.max(increase, 1);
  }
  return clampStability(safeS * increase);
}

/**
 * Post-lapse stability: min(longTerm, shortTerm, safeS) matching FSRS-6 specification
 * and preventing custom weights with w[17]*w[18] < 0 from increasing stability on a lapse.
 */
export function forgetStability(
  d: number,
  s: number,
  r: number,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
): number {
  assertFiniteNumber(d, "difficulty");
  assertFiniteNumber(s, "stability");
  assertFiniteNumber(r, "retrievability");
  ensureWeights(weights);
  const safeS = Math.max(s, FSRS6_S_MIN);
  const safeD = clampDifficulty(d);
  const longTerm =
    weights[11] *
    Math.pow(safeD, -weights[12]) *
    (Math.pow(safeS + 1, weights[13]) - 1) *
    Math.exp(weights[14] * (1 - r));
  const shortTerm = safeS / Math.exp(weights[17] * weights[18]);
  return clampStability(Math.min(longTerm, shortTerm, safeS));
}

/**
 * Successful multi-day recall stability update with Hard penalty (w[15]) and Easy bonus (w[16]).
 */
export function recallStability(
  d: number,
  s: number,
  r: number,
  rating: Rating,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
): number {
  assertFiniteNumber(d, "difficulty");
  assertFiniteNumber(s, "stability");
  assertFiniteNumber(r, "retrievability");
  assertRating(rating);
  ensureWeights(weights);
  const safeS = Math.max(s, FSRS6_S_MIN);
  const safeD = clampDifficulty(d);
  const hardPenalty = rating === 2 ? weights[15] : 1;
  const easyBonus = rating === 4 ? weights[16] : 1;
  const growth =
    Math.exp(weights[8]) *
    (11 - safeD) *
    Math.pow(safeS, -weights[9]) *
    (Math.exp(weights[10] * (1 - r)) - 1) *
    hardPenalty *
    easyBonus;
  return clampStability(safeS * (1 + growth));
}

/**
 * Exact continuous interval (before rounding) at which retrievability equals desiredRetention.
 */
export function rawNextInterval(
  stability: number,
  desiredRetention: number,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
): number {
  assertFiniteNumber(stability, "stability");
  assertFiniteNumber(desiredRetention, "desiredRetention");
  const decay = fsrsDecay(weights);
  const factor = Math.pow(0.9, 1 / decay) - 1;
  const r = Math.min(Math.max(desiredRetention, 0.01), 0.9999);
  return (Math.max(stability, FSRS6_S_MIN) / factor) * (Math.pow(r, 1 / decay) - 1);
}

/**
 * Integer review interval in days, clamped to [1, maxIntervalDays].
 */
export function nextInterval(
  stability: number,
  desiredRetention: number,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
  maxIntervalDays = FSRS6_S_MAX,
): number {
  assertFiniteNumber(maxIntervalDays, "maxIntervalDays");
  if (maxIntervalDays < 1) {
    throw new RangeError(`maxIntervalDays must be >= 1, got ${maxIntervalDays}.`);
  }
  const raw = rawNextInterval(stability, desiredRetention, weights);
  return Math.min(Math.max(Math.round(raw), 1), maxIntervalDays);
}

/**
 * Create a brand-new unreviewed FSRS-6 card.
 */
export function createFsrs6Card(id?: string): Fsrs6Card {
  return {
    id,
    stability: null,
    difficulty: null,
    reps: 0,
    lapses: 0,
    lastReviewDay: null,
    dueDay: 0,
    lastInterval: 0,
  };
}

/**
 * Apply a review rating to an FSRS-6 card at `nowDay` and return updated state + scheduled interval.
 */
export function reviewCard(
  card: Fsrs6Card,
  rating: Rating,
  nowDay: number,
  desiredRetention = 0.9,
  weights: readonly number[] = DEFAULT_FSRS6_WEIGHTS,
  maxIntervalDays = FSRS6_S_MAX,
): Fsrs6ReviewResult {
  assertRating(rating);
  assertFiniteNumber(nowDay, "nowDay");
  assertFiniteNumber(desiredRetention, "desiredRetention");
  assertFiniteNumber(maxIntervalDays, "maxIntervalDays");
  if (maxIntervalDays < 1) {
    throw new RangeError(`maxIntervalDays must be >= 1, got ${maxIntervalDays}.`);
  }
  assertWeights(weights);

  let nextS: number;
  let nextD: number;
  let elapsedDays: number;
  let retrievability: number;
  let lapses = card.lapses;
  let effectiveReviewDay = nowDay;

  if (
    card.reps === 0 ||
    card.stability === null ||
    card.difficulty === null ||
    card.lastReviewDay === null
  ) {
    elapsedDays = 0;
    retrievability = 1;
    nextS = initialStability(rating, weights);
    nextD = initialDifficulty(rating, true, weights);
    if (rating === 1) lapses += 1;
  } else {
    assertFiniteNumber(card.stability, "card.stability");
    assertFiniteNumber(card.difficulty, "card.difficulty");
    assertFiniteNumber(card.lastReviewDay, "card.lastReviewDay");
    // Clamp negative elapsed days to 0 (same-day path) without rewinding lastReviewDay.
    elapsedDays = Math.max(0, nowDay - card.lastReviewDay);
    effectiveReviewDay = Math.max(nowDay, card.lastReviewDay);
    retrievability = forgettingCurve(elapsedDays, card.stability, weights);
    nextD = nextDifficulty(card.difficulty, rating, weights);

    if (elapsedDays < 1) {
      nextS = shortTermStability(card.stability, rating, weights);
    } else if (rating === 1) {
      nextS = forgetStability(card.difficulty, card.stability, retrievability, weights);
    } else {
      nextS = recallStability(
        card.difficulty,
        card.stability,
        retrievability,
        rating,
        weights,
      );
    }

    if (rating === 1) lapses += 1;
  }

  const interval = nextInterval(nextS, desiredRetention, weights, maxIntervalDays);

  const updated: Fsrs6Card = {
    ...card,
    stability: nextS,
    difficulty: nextD,
    reps: card.reps + 1,
    lapses,
    lastReviewDay: effectiveReviewDay,
    dueDay: effectiveReviewDay + interval,
    lastInterval: interval,
  };

  return {
    card: updated,
    interval,
    elapsedDays,
    retrievability,
  };
}
