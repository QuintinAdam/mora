// SPDX-License-Identifier: MIT
import { DEFAULT_FSRS6_WEIGHTS, getPreset, type AlgorithmName } from "@mora-jp/sim";

export type AppView = "sim" | "hub";

export interface PlaygroundState {
  view: AppView;
  presetId: string;
  days: number;
  newPerDay: number;
  targetRetention: number;
  accuracy: number;
  reviewCap: number;
  burnoutThreshold: number;
  unlockAccuracy: number;
  seed: number;
  algorithms: AlgorithmName[];
  customWeightsText: string;
  customYamlText: string;
}

export const DEFAULT_STATE: PlaygroundState = {
  view: "sim",
  presetId: "core-2k-jp",
  days: 180,
  newPerDay: 15,
  targetRetention: 0.9,
  accuracy: 1.0,
  reviewCap: 200,
  burnoutThreshold: 120,
  unlockAccuracy: 0.85,
  seed: 42,
  algorithms: ["fsrs6", "sm2", "leitner"],
  customWeightsText: DEFAULT_FSRS6_WEIGHTS.join(", "),
  customYamlText: "",
};

function clampNum(v: string | null, fallback: number, lo: number, hi: number): number {
  if (v === null) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, lo), hi);
}

/**
 * Decode playground state from URL hash (`#view=sim&preset=...`).
 */
export function readStateFromHash(): PlaygroundState {
  const hash = window.location.hash.replace(/^#/, "");
  if (!hash) return { ...DEFAULT_STATE, algorithms: [...DEFAULT_STATE.algorithms] };
  const params = new URLSearchParams(hash);

  const viewParam = params.get("view");
  const view: AppView = viewParam === "hub" ? "hub" : "sim";

  const algoRaw = params.get("algos");
  let algorithms: AlgorithmName[] = [...DEFAULT_STATE.algorithms];
  if (algoRaw) {
    const parsed = algoRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s): s is AlgorithmName => s === "fsrs6" || s === "sm2" || s === "leitner");
    if (parsed.length > 0) algorithms = parsed;
  }

  const rawPreset = params.get("preset") || DEFAULT_STATE.presetId;
  const presetId = getPreset(rawPreset) ? rawPreset : DEFAULT_STATE.presetId;

  return {
    view,
    presetId,
    days: Math.round(clampNum(params.get("days"), DEFAULT_STATE.days, 30, 365)),
    newPerDay: Math.round(clampNum(params.get("new"), DEFAULT_STATE.newPerDay, 1, 60)),
    targetRetention: Number(
      clampNum(params.get("r"), DEFAULT_STATE.targetRetention, 0.75, 0.97).toFixed(2),
    ),
    accuracy: Number(clampNum(params.get("acc"), DEFAULT_STATE.accuracy, 0.75, 1.15).toFixed(2)),
    reviewCap: Math.round(clampNum(params.get("cap"), DEFAULT_STATE.reviewCap, 30, 400)),
    burnoutThreshold: Math.round(
      clampNum(params.get("burn"), DEFAULT_STATE.burnoutThreshold, 30, 300),
    ),
    unlockAccuracy: Number(
      clampNum(params.get("gate"), DEFAULT_STATE.unlockAccuracy, 0.6, 0.95).toFixed(2),
    ),
    seed: Math.round(clampNum(params.get("seed"), DEFAULT_STATE.seed, 0, 999999)),
    algorithms,
    customWeightsText: params.get("w") || DEFAULT_STATE.customWeightsText,
    customYamlText: "",
  };
}

/**
 * Encode current state cleanly into URL hash without adding noisy history entries.
 */
export function writeStateToHash(state: PlaygroundState): void {
  const params = new URLSearchParams();
  params.set("view", state.view);
  params.set("preset", state.presetId);
  params.set("days", String(state.days));
  params.set("new", String(state.newPerDay));
  params.set("r", state.targetRetention.toFixed(2));
  params.set("acc", state.accuracy.toFixed(2));
  params.set("cap", String(state.reviewCap));
  params.set("burn", String(state.burnoutThreshold));
  params.set("gate", state.unlockAccuracy.toFixed(2));
  params.set("algos", state.algorithms.join(","));
  if (state.seed !== DEFAULT_STATE.seed) {
    params.set("seed", String(state.seed));
  }
  const defaultW = DEFAULT_FSRS6_WEIGHTS.join(", ");
  const trimmedW = state.customWeightsText.trim();
  if (trimmedW && trimmedW !== defaultW && parseCustomWeights(trimmedW).weights !== null) {
    params.set("w", trimmedW.replace(/\s+/g, ""));
  }
  const nextHash = `#${params.toString()}`;
  if (window.location.hash !== nextHash) {
    history.replaceState(null, "", nextHash);
  }
}

export function parseCustomWeights(text: string): { weights: number[] | null; error: string | null } {
  const trimmed = text.trim();
  if (!trimmed) return { weights: [...DEFAULT_FSRS6_WEIGHTS], error: null };
  try {
    let raw: unknown[];
    if (trimmed.startsWith("[")) {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!Array.isArray(parsed)) {
        return { weights: null, error: "JSON weights must be an array of 21 numbers." };
      }
      raw = parsed;
    } else {
      const parts = trimmed.split(",");
      if (parts.some((s) => s.trim() === "")) {
        return {
          weights: null,
          error: "Weights list contains an empty entry. Fix it to re-run FSRS-6.",
        };
      }
      raw = parts.map((s) => Number(s.trim()));
    }
    if (raw.length !== 21 || raw.some((v) => typeof v !== "number" || !Number.isFinite(v))) {
      return {
        weights: null,
        error: `Expected 21 finite numbers (got ${raw.length}). Fix weights to re-run FSRS-6.`,
      };
    }
    const weights = raw as number[];
    if (weights.slice(0, 4).some((v) => v <= 0) || weights[20] <= 0) {
      return {
        weights: null,
        error: "Initial stability weights w[0..3] and decay weight w[20] must be > 0.",
      };
    }
    return { weights, error: null };
  } catch {
    return {
      weights: null,
      error: "Could not parse weights. Use 21 comma-separated numbers or a JSON array.",
    };
  }
}
