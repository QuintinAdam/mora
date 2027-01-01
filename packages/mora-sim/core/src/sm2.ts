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

/**
 * Map 4-point FSRS/Anki rating (1..4) onto SM-2 quality grade q (0..5):
 * Again(1) -> 1, Hard(2) -> 3, Good(3) -> 4, Easy(4) -> 5.
 */
export function ratingToSm2Quality(rating: Rating): number {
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
