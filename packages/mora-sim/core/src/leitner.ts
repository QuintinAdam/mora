// SPDX-License-Identifier: MIT
import type { LeitnerCard, LeitnerReviewResult, Rating } from "./types.js";

export const DEFAULT_LEITNER_SCHEDULE: readonly number[] = Object.freeze([1, 2, 4, 8, 16]);
export const SEVEN_BOX_LEITNER_SCHEDULE: readonly number[] = Object.freeze([
  1, 2, 4, 8, 16, 32, 64,
]);

/**
 * Create a brand-new Leitner box card (box 0 = unintroduced / first slot).
 */
export function createLeitnerCard(id?: string): LeitnerCard {
  return {
    id,
    box: 0,
    reps: 0,
    lapses: 0,
    lastReviewDay: null,
    dueDay: 0,
    lastInterval: 0,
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
 * Classic Leitner system update with configurable box intervals (e.g. 5-box or 7-box).
 * - Again (1): reset to box 0
 * - Hard (2): stay in current box
 * - Good (3): advance 1 box
 * - Easy (4): advance 2 boxes (clamped to top box)
 */
export function reviewLeitnerCard(
  card: LeitnerCard,
  rating: Rating,
  nowDay: number,
  schedule: readonly number[] = DEFAULT_LEITNER_SCHEDULE,
  maxIntervalDays = 36500,
): LeitnerReviewResult {
  assertRating(rating);
  assertFiniteNumber(nowDay, "nowDay");
  assertFiniteNumber(maxIntervalDays, "maxIntervalDays");
  if (maxIntervalDays < 1) {
    throw new RangeError(`maxIntervalDays must be >= 1, got ${maxIntervalDays}.`);
  }
  assertFiniteNumber(card.box, "card.box");
  assertFiniteNumber(card.reps, "card.reps");
  assertFiniteNumber(card.lapses, "card.lapses");

  if (!Array.isArray(schedule) || !schedule.length) {
    throw new Error("Leitner schedule must contain at least one positive day interval.");
  }
  for (let i = 0; i < schedule.length; i++) {
    const entry = schedule[i];
    if (typeof entry !== "number" || !Number.isFinite(entry) || entry <= 0) {
      throw new RangeError(
        `Leitner schedule entry at index ${i} must be a finite number > 0, got ${String(entry)}.`,
      );
    }
  }

  const maxBox = schedule.length - 1;
  const currentBox = Math.min(Math.max(Math.trunc(card.box), 0), maxBox);
  let nextBox = currentBox;
  let lapses = card.lapses;

  if (rating === 1) {
    nextBox = 0;
    lapses += 1;
  } else if (rating === 2) {
    nextBox = currentBox;
  } else if (rating === 3) {
    nextBox = Math.min(currentBox + 1, maxBox);
  } else {
    nextBox = Math.min(currentBox + 2, maxBox);
  }

  const rawInterval = schedule[nextBox];
  const interval = Math.min(Math.max(Math.round(rawInterval), 1), maxIntervalDays);

  return {
    card: {
      ...card,
      box: nextBox,
      reps: card.reps + 1,
      lapses,
      lastReviewDay: nowDay,
      dueDay: nowDay + interval,
      lastInterval: interval,
    },
    interval,
  };
}
