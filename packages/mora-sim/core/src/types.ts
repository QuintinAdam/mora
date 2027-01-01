// SPDX-License-Identifier: MIT

/**
 * Spaced-repetition review rating matching FSRS-6 & Anki conventions:
 * 1 = Again (lapse), 2 = Hard, 3 = Good, 4 = Easy.
 */
export type Rating = 1 | 2 | 3 | 4;

export const Rating = {
  Again: 1 as Rating,
  Hard: 2 as Rating,
  Good: 3 as Rating,
  Easy: 4 as Rating,
} as const;

export type AlgorithmName = "fsrs6" | "sm2" | "leitner";

export interface Fsrs6Card {
  id?: string;
  stability: number | null;
  difficulty: number | null;
  reps: number;
  lapses: number;
  lastReviewDay: number | null;
  dueDay: number;
  lastInterval: number;
}

export interface Fsrs6ReviewResult {
  card: Fsrs6Card;
  interval: number;
  elapsedDays: number;
  retrievability: number;
}

export interface Sm2Card {
  id?: string;
  easeFactor: number;
  interval: number;
  repetitions: number;
  lapses: number;
  lastReviewDay: number | null;
  dueDay: number;
}

export interface Sm2ReviewResult {
  card: Sm2Card;
  interval: number;
}

export interface LeitnerCard {
  id?: string;
  box: number;
  reps: number;
  lapses: number;
  lastReviewDay: number | null;
  dueDay: number;
  lastInterval: number;
}

export interface LeitnerReviewResult {
  card: LeitnerCard;
  interval: number;
}

export interface StageDefinition {
  id: string;
  name: string;
  cardCount: number;
  /** Stage IDs that must meet the unlock gate before this stage unlocks. */
  requires?: string[];
  /** Relative intrinsic difficulty multiplier (default 1.0, range 0.5–2.0). */
  difficulty?: number;
  /** Optional description for UI & CLI summaries. */
  description?: string;
}

export interface Curriculum {
  id: string;
  name: string;
  description: string;
  domain?: string;
  /** Average seconds per review card (used for study-time estimates). */
  secondsPerReview?: number;
  /** Average seconds per new card introduction. */
  secondsPerNew?: number;
  /** Default fraction of prerequisite stage cards required to be recalled/retained to unlock dependents. */
  defaultUnlockAccuracy?: number;
  /** Default fraction of prerequisite stage cards that must have been seen at least once before unlocking. */
  defaultUnlockCoverage?: number;
  stages: StageDefinition[];
}

export interface SimulationOptions {
  /** Number of simulated days (1–730). Default: 180. */
  days?: number;
  /** Max new cards introduced per day. Default: 15. */
  newPerDay?: number;
  /** Target retention for FSRS-6 scheduling (0.70–0.99). Default: 0.90. */
  targetRetention?: number;
  /** Learner accuracy multiplier (0.50–1.30). Default: 1.0. */
  accuracy?: number;
  /** Max scheduled reviews completed per day before carrying over backlog. Default: 200. */
  reviewCap?: number;
  /** Review count above which a day is flagged as a burnout spike. Default: 120. */
  burnoutThreshold?: number;
  /** Prerequisite unlock gate accuracy threshold (0.50–0.99). Default: curriculum default or 0.85. */
  unlockAccuracy?: number;
  /** Fraction of prerequisite cards that must be introduced before unlock gate checks mastery. Default: 0.85. */
  unlockCoverage?: number;
  /** Deterministic PRNG seed. Default: 42. */
  seed?: number;
  /** Custom 21-parameter FSRS-6 weights (e.g. exported from rehearse / rehearse-rails). */
  weights?: readonly number[];
  /** Custom Leitner box interval schedule in days. Default: [1, 2, 4, 8, 16]. */
  leitnerSchedule?: readonly number[];
  /** Interval threshold in days to consider a card "mastered". Default: 21. */
  masteredIntervalDays?: number;
  /** Max scheduling interval in days. Default: 36500. */
  maxIntervalDays?: number;
}

export interface DailyPoint {
  day: number;
  newCards: number;
  reviews: number;
  lapses: number;
  totalLoad: number;
  backlog: number;
  /** End-of-day fleet retrievability averaged across all introduced cards. */
  retention: number;
  /** Observed pass rate on due reviews completed this day (undefined if no due reviews). */
  reviewRetention?: number;
  unlockedCards: number;
  introducedCards: number;
  masteredCards: number;
  minutes: number;
  burnout: boolean;
}

export interface SimulationKPIs {
  totalReviews: number;
  totalNewCards: number;
  avgDailyReviews: number;
  peakDailyReviews: number;
  /** Weighted average end-of-day fleet retrievability (0 when totalCards === 0). */
  avgRetention: number;
  /** Final day end-of-day fleet retrievability (0 when totalCards === 0). */
  finalRetention: number;
  /** Overall pass rate across all completed due reviews (undefined if no due reviews). */
  avgReviewRetention?: number;
  /** Pass rate on the most recent day with due reviews (undefined if no due reviews). */
  finalReviewRetention?: number;
  masteredCards: number;
  unlockedCards: number;
  totalCards: number;
  burnoutDays: number;
  maxBacklog: number;
  totalMinutes: number;
}

export interface StageUnlockEvent {
  stageId: string;
  stageName: string;
  day: number;
}

export interface SimulationResult {
  algorithm: AlgorithmName;
  curriculumId: string;
  days: number;
  daily: DailyPoint[];
  kpis: SimulationKPIs;
  unlockEvents: StageUnlockEvent[];
}

export interface ComparisonResult {
  curriculum: Curriculum;
  options: Required<
    Pick<
      SimulationOptions,
      | "days"
      | "newPerDay"
      | "targetRetention"
      | "accuracy"
      | "reviewCap"
      | "burnoutThreshold"
      | "unlockAccuracy"
      | "unlockCoverage"
      | "seed"
      | "masteredIntervalDays"
      | "maxIntervalDays"
    >
  > & {
    weights: number[];
    leitnerSchedule: number[];
  };
  results: Partial<Record<AlgorithmName, SimulationResult>>;
  algorithms: AlgorithmName[];
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
}
