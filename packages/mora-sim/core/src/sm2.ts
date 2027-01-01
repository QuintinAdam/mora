// SPDX-License-Identifier: MIT
import type { Rating, Sm2Card, Sm2ReviewResult } from "./types.js";

export const SM2_MIN_EASE = 1.3;
export const SM2_INITIAL_EASE = 2.5;

/**
 * Create a brand-new SM-2 card.
 */
export function createSm2Card(id?: string): Sm2Card {
  return {
    id,
    easeFactor: SM2_INITIAL_EASE,
    interval: 0,
    repetitions: 0,
    lapses: 0,
    lastReviewDay: null,
    dueDay: 0,
  };
}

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

/**
 * Map 4-point FSRS/Anki rating (1..4) onto SM-2 quality grade q (0..5):
 * Again(1) -> 1, Hard(2) -> 3, Good(3) -> 4, Easy(4) -> 5.
 */
export function ratingToSm2Quality(rating: Rating): number {
  assertRating(rating);
  switch (rating) {
    case 1:
      return 1;
    case 2:
      return 3;
    case 3:
      return 4;
    case 4:
      return 5;
  }
}

/**
 * Classic SuperMemo-2 update rule adapted to the 4-button rating scale.
 */
export function reviewSm2Card(
  card: Sm2Card,
  rating: Rating,
  nowDay: number,
  maxIntervalDays = 36500,
): Sm2ReviewResult {
  assertRating(rating);
  assertFiniteNumber(nowDay, "nowDay");
  assertFiniteNumber(maxIntervalDays, "maxIntervalDays");
  if (maxIntervalDays < 1) {
    throw new RangeError(`maxIntervalDays must be >= 1, got ${maxIntervalDays}.`);
  }
  assertFiniteNumber(card.easeFactor, "card.easeFactor");
  assertFiniteNumber(card.interval, "card.interval");
  assertFiniteNumber(card.repetitions, "card.repetitions");
  assertFiniteNumber(card.lapses, "card.lapses");

  const q = ratingToSm2Quality(rating);

  let repetitions = card.repetitions;
  let interval = card.interval;
  let lapses = card.lapses;
  let easeFactor = card.easeFactor;

  if (q < 3) {
    repetitions = 0;
    interval = 1;
    lapses += 1;
  } else {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easeFactor);
    }
    if (rating === 4) {
      interval = Math.round(interval * 1.3);
    }
    repetitions += 1;
  }

  easeFactor = easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (easeFactor < SM2_MIN_EASE) {
    easeFactor = SM2_MIN_EASE;
  }

  interval = Math.min(Math.max(interval, 1), maxIntervalDays);

  return {
    card: {
      ...card,
      easeFactor,
      interval,
      repetitions,
      lapses,
      lastReviewDay: nowDay,
      dueDay: nowDay + interval,
    },
    interval,
  };
}
