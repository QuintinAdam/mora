// SPDX-License-Identifier: MIT
import {
  DEFAULT_FSRS6_WEIGHTS,
  assertWeights,
  createFsrs6Card,
  forgettingCurve,
  reviewCard as reviewFsrs6Card,
} from "./fsrs6.js";
import {
  DEFAULT_LEITNER_SCHEDULE,
  createLeitnerCard,
  reviewLeitnerCard,
} from "./leitner.js";
import { createSm2Card, reviewSm2Card } from "./sm2.js";
import type {
  AlgorithmName,
  ComparisonResult,
  Curriculum,
  DailyPoint,
  Fsrs6Card,
  LeitnerCard,
  Rating,
  SimulationOptions,
  SimulationResult,
  Sm2Card,
  StageUnlockEvent,
} from "./types.js";

/**
 * Deterministic 32-bit seeded PRNG (mulberry32).
 */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function mixSeed(a: number, b: number, c = 0): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ Math.imul(b + 1, 0xc2b2ae35), 0x27d4eb2f) >>> 0;
  h = Math.imul(h ^ Math.imul(c + 1, 0x165667b1), 0x85ebca6b) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

function assertFiniteInRange(value: number, name: string, lo: number, hi: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < lo || value > hi) {
    throw new RangeError(`${name} must be a finite number in [${lo}, ${hi}], got ${String(value)}.`);
  }
  return value;
}

interface SimCardState {
  index: number;
  stageIndex: number;
  intrinsicDifficulty: number;
  introduced: boolean;
  unlocked: boolean;
  /** Number of reviews completed on this card (used for paired per-card RNG streams). */
  reviewCount: number;
  /** Latent "true" memory state for ground-truth learner recall modeling (independent of scheduler). */
  trueStability: number;
  trueDifficulty: number | null;
  trueReps: number;
  trueLapses: number;
  trueLastReviewDay: number | null;
  /** Scheduler-specific card state. */
  fsrs: Fsrs6Card;
  sm2: Sm2Card;
  leitner: LeitnerCard;
}

function getDueDay(card: SimCardState, algorithm: AlgorithmName): number {
  if (algorithm === "fsrs6") return card.fsrs.dueDay;
  if (algorithm === "sm2") return card.sm2.dueDay;
  return card.leitner.dueDay;
}

function getScheduledInterval(card: SimCardState, algorithm: AlgorithmName): number {
  if (algorithm === "fsrs6") return card.fsrs.lastInterval;
  if (algorithm === "sm2") return card.sm2.interval;
  return card.leitner.lastInterval;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

/**
 * Estimate recall probability from the learner's latent memory state, applying learner
 * accuracy once without double-compounding it into latent stability.
 */
function trueRecallProbability(
  card: SimCardState,
  day: number,
  accuracy: number,
  weights: readonly number[],
): number {
  if (!card.introduced || card.trueLastReviewDay === null) return 0;
  const elapsed = Math.max(0, day - card.trueLastReviewDay);
  const baseR = forgettingCurve(elapsed, card.trueStability, weights);
  const adjusted = Math.pow(Math.max(baseR, 1e-6), 1 / accuracy);
  return clamp(adjusted, 0.05, 0.995);
}

function sampleRating(
  recalled: boolean,
  recallProb: number,
  rng: () => number,
  isNew: boolean,
): Rating {
  const u = rng();
  if (isNew) {
    if (!recalled) return 1;
    if (u < 0.14) return 2;
    if (u < 0.80) return 3;
    return 4;
  }
  if (!recalled) return 1;
  // When recall was effortless, Easy is more likely; when borderline, Hard is more likely.
  const hardShare = clamp(0.32 - (recallProb - 0.7) * 0.65, 0.08, 0.34);
  const easyShare = clamp(0.10 + (recallProb - 0.75) * 0.45, 0.08, 0.28);
  if (u < hardShare) return 2;
  if (u < 1 - easyShare) return 3;
  return 4;
}

export function resolveSimulationOptions(
  curriculum: Curriculum,
  options: SimulationOptions = {},
): ComparisonResult["options"] {
  const weights = options.weights ? [...options.weights] : [...DEFAULT_FSRS6_WEIGHTS];
  assertWeights(weights);
  const leitnerSchedule = options.leitnerSchedule
    ? [...options.leitnerSchedule]
    : [...DEFAULT_LEITNER_SCHEDULE];
  if (leitnerSchedule.length === 0) {
    throw new Error("leitnerSchedule must contain at least one positive day interval.");
  }
  for (let i = 0; i < leitnerSchedule.length; i++) {
    const entry = leitnerSchedule[i];
    if (typeof entry !== "number" || !Number.isFinite(entry) || entry <= 0) {
      throw new RangeError(
        `leitnerSchedule[${i}] must be a finite number > 0, got ${String(entry)}.`,
      );
    }
  }

  const rawSeed = options.seed ?? 42;
  if (typeof rawSeed !== "number" || !Number.isFinite(rawSeed) || !Number.isInteger(rawSeed) || rawSeed < 0) {
    throw new RangeError(`seed must be a non-negative finite integer, got ${String(rawSeed)}.`);
  }

  const masteredIntervalDays = assertFiniteInRange(
    options.masteredIntervalDays ?? 21,
    "masteredIntervalDays",
    1,
    36500,
  );
  const maxIntervalDays = assertFiniteInRange(
    options.maxIntervalDays ?? 36500,
    "maxIntervalDays",
    1,
    365000,
  );

  return {
    days: Math.round(assertFiniteInRange(options.days ?? 180, "days", 1, 730)),
    newPerDay: Math.round(assertFiniteInRange(options.newPerDay ?? 15, "newPerDay", 0, 500)),
    targetRetention: assertFiniteInRange(options.targetRetention ?? 0.9, "targetRetention", 0.7, 0.99),
    accuracy: assertFiniteInRange(options.accuracy ?? 1.0, "accuracy", 0.5, 1.3),
    reviewCap: Math.round(assertFiniteInRange(options.reviewCap ?? 200, "reviewCap", 1, 5000)),
    burnoutThreshold: Math.round(
      assertFiniteInRange(options.burnoutThreshold ?? 120, "burnoutThreshold", 1, 5000),
    ),
    unlockAccuracy: assertFiniteInRange(
      options.unlockAccuracy ?? curriculum.defaultUnlockAccuracy ?? 0.85,
      "unlockAccuracy",
      0.5,
      0.99,
    ),
    unlockCoverage: assertFiniteInRange(
      options.unlockCoverage ?? curriculum.defaultUnlockCoverage ?? 0.85,
      "unlockCoverage",
      0.1,
      1.0,
    ),
    seed: rawSeed >>> 0,
    masteredIntervalDays: Math.round(masteredIntervalDays),
    maxIntervalDays: Math.round(maxIntervalDays),
    weights,
    leitnerSchedule,
  };
}

/**
 * Run a deterministic, zero-fuzz workload simulation for a single scheduler algorithm.
 */
export function runSimulation(
  curriculum: Curriculum,
  algorithm: AlgorithmName,
  rawOptions: SimulationOptions = {},
): SimulationResult {
  const opts = resolveSimulationOptions(curriculum, rawOptions);

  const secondsPerNew = curriculum.secondsPerNew ?? 20;
  const secondsPerReview = curriculum.secondsPerReview ?? 7;

  const stageIdToIndex = new Map<string, number>();
  curriculum.stages.forEach((stage, i) => stageIdToIndex.set(stage.id, i));

  const stageUnlocked = curriculum.stages.map((s) => !s.requires || s.requires.length === 0);
  const unlockEvents: StageUnlockEvent[] = [];
  curriculum.stages.forEach((s, i) => {
    if (stageUnlocked[i]) {
      unlockEvents.push({ stageId: s.id, stageName: s.name, day: 1 });
    }
  });

  // Allocate card pool grouped by stage with per-card keyed difficulty variance
  // so every scheduler faces identical cards and paired common random numbers.
  const cards: SimCardState[] = [];
  const stageCardIndices: number[][] = curriculum.stages.map(() => []);

  curriculum.stages.forEach((stage, stageIdx) => {
    const baseDiff = stage.difficulty ?? 1.0;
    for (let c = 0; c < stage.cardCount; c++) {
      const idx = cards.length;
      const cardInitRng = mulberry32(mixSeed(opts.seed, idx, 0));
      const variance = (cardInitRng() - 0.5) * 0.28;
      const intrinsicDifficulty = clamp(baseDiff + variance, 0.55, 1.85);
      const id = `${stage.id}:${c}`;
      cards.push({
        index: idx,
        stageIndex: stageIdx,
        intrinsicDifficulty,
        introduced: false,
        unlocked: stageUnlocked[stageIdx],
        reviewCount: 0,
        trueStability: 0,
        trueDifficulty: null,
        trueReps: 0,
        trueLapses: 0,
        trueLastReviewDay: null,
        fsrs: createFsrs6Card(id),
        sm2: createSm2Card(id),
        leitner: createLeitnerCard(id),
      });
      stageCardIndices[stageIdx].push(idx);
    }
  });

  const applyReview = (card: SimCardState, rating: Rating, day: number, isNew: boolean): void => {
    // Update latent ground-truth memory using FSRS-6 dynamics under default weights,
    // persisting difficulty/reps/lapses across reviews. Learner accuracy is applied once
    // in trueRecallProbability so it never double-compounds with stability.
    const truthResult = reviewFsrs6Card(
      {
        stability: card.trueReps > 0 ? card.trueStability : null,
        difficulty: card.trueDifficulty,
        reps: card.trueReps,
        lapses: card.trueLapses,
        lastReviewDay: card.trueLastReviewDay,
        dueDay: 0,
        lastInterval: 0,
      },
      rating,
      day,
      opts.targetRetention,
      DEFAULT_FSRS6_WEIGHTS,
      opts.maxIntervalDays,
    );
    const updatedTruth = truthResult.card;
    if (isNew) {
      card.trueStability = Math.max(
        0.1,
        (updatedTruth.stability ?? 0.5) / Math.sqrt(card.intrinsicDifficulty),
      );
      card.trueDifficulty = clamp(
        (updatedTruth.difficulty ?? 5.0) * card.intrinsicDifficulty,
        1,
        10,
      );
    } else {
      card.trueStability = Math.max(0.1, updatedTruth.stability ?? 0.5);
      card.trueDifficulty = updatedTruth.difficulty;
    }
    card.trueReps = updatedTruth.reps;
    card.trueLapses = updatedTruth.lapses;
    card.trueLastReviewDay = updatedTruth.lastReviewDay;
    card.reviewCount += 1;

    if (algorithm === "fsrs6") {
      card.fsrs = reviewFsrs6Card(
        card.fsrs,
        rating,
        day,
        opts.targetRetention,
        opts.weights,
        opts.maxIntervalDays,
      ).card;
    } else if (algorithm === "sm2") {
      card.sm2 = reviewSm2Card(card.sm2, rating, day, opts.maxIntervalDays).card;
    } else {
      card.leitner = reviewLeitnerCard(
        card.leitner,
        rating,
        day,
        opts.leitnerSchedule,
        opts.maxIntervalDays,
      ).card;
    }
  };

  const daily: DailyPoint[] = [];
  let totalReviews = 0;
  let totalDueReviewsPassed = 0;
  let lastReviewRetention: number | undefined;
  let totalNewCards = 0;
  let peakDailyReviews = 0;
  let burnoutDays = 0;
  let maxBacklog = 0;
  let totalMinutes = 0;
  let retentionWeightedSum = 0;
  let retentionWeightTotal = 0;

  for (let day = 1; day <= opts.days; day++) {
    // 1. Check DAG prerequisite unlock gates at start of day
    for (let sIdx = 0; sIdx < curriculum.stages.length; sIdx++) {
      if (stageUnlocked[sIdx]) continue;
      const reqs = curriculum.stages[sIdx].requires ?? [];
      const allMet = reqs.every((reqId) => {
        const reqIdx = stageIdToIndex.get(reqId);
        if (reqIdx === undefined) return true;
        const indices = stageCardIndices[reqIdx];
        if (indices.length === 0) return true;
        let seen = 0;
        let retentionSum = 0;
        for (const cIdx of indices) {
          const card = cards[cIdx];
          if (card.introduced) {
            seen++;
            retentionSum += trueRecallProbability(card, day, opts.accuracy, DEFAULT_FSRS6_WEIGHTS);
          }
        }
        const coverage = seen / indices.length;
        const avgR = seen > 0 ? retentionSum / seen : 0;
        return coverage >= opts.unlockCoverage && avgR >= opts.unlockAccuracy;
      });

      if (allMet) {
        stageUnlocked[sIdx] = true;
        for (const cIdx of stageCardIndices[sIdx]) {
          cards[cIdx].unlocked = true;
        }
        unlockEvents.push({
          stageId: curriculum.stages[sIdx].id,
          stageName: curriculum.stages[sIdx].name,
          day,
        });
      }
    }

    // 2. Gather due reviews (ordered oldest-overdue first for realistic backlog handling)
    const dueIndices: number[] = [];
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (c.introduced && getDueDay(c, algorithm) <= day) {
        dueIndices.push(i);
      }
    }
    dueIndices.sort((a, b) => getDueDay(cards[a], algorithm) - getDueDay(cards[b], algorithm));

    const reviewsToday = Math.min(dueIndices.length, opts.reviewCap);
    const backlog = dueIndices.length - reviewsToday;
    let lapsesToday = 0;
    let passedToday = 0;

    for (let i = 0; i < reviewsToday; i++) {
      const card = cards[dueIndices[i]];
      const cardRng = mulberry32(mixSeed(opts.seed, card.index, card.reviewCount + 1));
      const rProb = trueRecallProbability(card, day, opts.accuracy, DEFAULT_FSRS6_WEIGHTS);
      const recalled = cardRng() < rProb;
      const rating = sampleRating(recalled, rProb, cardRng, false);
      if (rating === 1) lapsesToday++;
      else passedToday++;
      applyReview(card, rating, day, false);
    }

    // 3. Introduce new cards up to daily new-card cap (respecting unlocked stages)
    let newToday = 0;
    if (opts.newPerDay > 0) {
      for (let i = 0; i < cards.length && newToday < opts.newPerDay; i++) {
        const card = cards[i];
        if (!card.unlocked || card.introduced) continue;
        card.introduced = true;
        const cardRng = mulberry32(mixSeed(opts.seed, card.index, card.reviewCount + 1));
        const firstRecallProb = clamp((0.86 * opts.accuracy) / Math.sqrt(card.intrinsicDifficulty), 0.35, 0.96);
        const recalled = cardRng() < firstRecallProb;
        const rating = sampleRating(recalled, firstRecallProb, cardRng, true);
        if (rating === 1) lapsesToday++;
        applyReview(card, rating, day, true);
        newToday++;
      }
    }

    // 4. Compute end-of-day metrics
    let unlockedCards = 0;
    let introducedCards = 0;
    let masteredCards = 0;
    let retentionSum = 0;

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (c.unlocked) unlockedCards++;
      if (c.introduced) {
        introducedCards++;
        retentionSum += trueRecallProbability(c, day, opts.accuracy, DEFAULT_FSRS6_WEIGHTS);
        if (getScheduledInterval(c, algorithm) >= opts.masteredIntervalDays) {
          masteredCards++;
        }
      }
    }

    const trueRetention =
      introducedCards > 0 ? retentionSum / introducedCards : cards.length === 0 ? 0 : 1;
    const reviewRetention =
      reviewsToday > 0 ? Number((passedToday / reviewsToday).toFixed(4)) : undefined;
    if (reviewRetention !== undefined) {
      lastReviewRetention = reviewRetention;
    }
    const totalLoad = reviewsToday + newToday;
    const minutes = (reviewsToday * secondsPerReview + newToday * secondsPerNew) / 60;
    const burnout = totalLoad > opts.burnoutThreshold;

    totalReviews += reviewsToday;
    totalDueReviewsPassed += passedToday;
    totalNewCards += newToday;
    if (totalLoad > peakDailyReviews) peakDailyReviews = totalLoad;
    if (burnout) burnoutDays++;
    if (backlog > maxBacklog) maxBacklog = backlog;
    totalMinutes += minutes;
    if (introducedCards > 0) {
      retentionWeightedSum += trueRetention * introducedCards;
      retentionWeightTotal += introducedCards;
    }

    daily.push({
      day,
      newCards: newToday,
      reviews: reviewsToday,
      lapses: lapsesToday,
      totalLoad,
      backlog,
      retention: Number(trueRetention.toFixed(4)),
      ...(reviewRetention !== undefined ? { reviewRetention } : {}),
      unlockedCards,
      introducedCards,
      masteredCards,
      minutes: Number(minutes.toFixed(2)),
      burnout,
    });
  }

  const last = daily[daily.length - 1];
  const avgDailyReviews = Number(((totalReviews + totalNewCards) / opts.days).toFixed(2));
  const avgRetention =
    retentionWeightTotal > 0
      ? Number((retentionWeightedSum / retentionWeightTotal).toFixed(4))
      : cards.length === 0
        ? 0
        : 1;
  const avgReviewRetention =
    totalReviews > 0 ? Number((totalDueReviewsPassed / totalReviews).toFixed(4)) : undefined;

  return {
    algorithm,
    curriculumId: curriculum.id,
    days: opts.days,
    daily,
    unlockEvents,
    kpis: {
      totalReviews,
      totalNewCards,
      avgDailyReviews,
      peakDailyReviews,
      avgRetention,
      finalRetention: last ? last.retention : cards.length === 0 ? 0 : 1,
      ...(avgReviewRetention !== undefined ? { avgReviewRetention } : {}),
      ...(lastReviewRetention !== undefined ? { finalReviewRetention: lastReviewRetention } : {}),
      masteredCards: last ? last.masteredCards : 0,
      unlockedCards: last ? last.unlockedCards : 0,
      totalCards: cards.length,
      burnoutDays,
      maxBacklog,
      totalMinutes: Number(totalMinutes.toFixed(1)),
    },
  };
}

/**
 * Run deterministic side-by-side comparisons across multiple algorithms.
 */
export function compareAlgorithms(
  curriculum: Curriculum,
  algorithms: readonly AlgorithmName[] = ["fsrs6", "sm2", "leitner"],
  options: SimulationOptions = {},
): ComparisonResult {
  const uniqueAlgorithms = Array.from(new Set<AlgorithmName>(algorithms));
  const resolved = resolveSimulationOptions(curriculum, options);
  const results: Partial<Record<AlgorithmName, SimulationResult>> = {};

  for (const algo of uniqueAlgorithms) {
    results[algo] = runSimulation(curriculum, algo, options);
  }

  return {
    curriculum,
    options: resolved,
    results,
    algorithms: uniqueAlgorithms,
  };
}
