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
  if (!schedule.length) {
    throw new Error("Leitner schedule must contain at least one positive day interval.");
  }

  const maxBox = schedule.length - 1;
  let nextBox = card.box;
  let lapses = card.lapses;

  if (rating === 1) {
    nextBox = 0;
    lapses += 1;
  } else if (rating === 2) {
    nextBox = card.box;
  } else if (rating === 3) {
    nextBox = Math.min(card.box + 1, maxBox);
  } else {
    nextBox = Math.min(card.box + 2, maxBox);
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
