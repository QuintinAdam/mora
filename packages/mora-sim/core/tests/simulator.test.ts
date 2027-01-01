// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { formatCsv, formatJson, formatSvg, formatTable } from "../src/format.js";
import { getPreset, listPresets, totalCardsInCurriculum } from "../src/presets.js";
import { compareAlgorithms, mulberry32, runSimulation } from "../src/simulator.js";
import type { Curriculum } from "../src/types.js";
import { validateCurriculum } from "../src/yaml.js";

describe("Built-in presets", () => {
  it("exposes 4 valid acyclic presets with expected stage and card counts", () => {
    const presets = listPresets();
    expect(presets.map((p) => p.id)).toEqual([
      "kana-spiral",
      "core-2k-jp",
      "kanji-dag",
      "medical-cert",
    ]);

    const expected: Record<string, { stages: number; cards: number }> = {
      "kana-spiral": { stages: 8, cards: 240 },
      "core-2k-jp": { stages: 6, cards: 2000 },
      "kanji-dag": { stages: 7, cards: 650 },
      "medical-cert": { stages: 5, cards: 1200 },
    };

    for (const p of presets) {
      expect(validateCurriculum(p).valid).toBe(true);
      expect(p.stages.length).toBe(expected[p.id].stages);
      expect(totalCardsInCurriculum(p)).toBe(expected[p.id].cards);
    }
  });
});

describe("Simulation engine", () => {
  it("mulberry32 is strictly deterministic for a given seed", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it("produces bit-identical runs for identical inputs and seed", () => {
    const kana = getPreset("kana-spiral")!;
    const run1 = runSimulation(kana, "fsrs6", { days: 90, seed: 123, targetRetention: 0.9 });
    const run2 = runSimulation(kana, "fsrs6", { days: 90, seed: 123, targetRetention: 0.9 });
    expect(run1).toEqual(run2);
  });

  it("respects DAG prerequisite unlock gating", () => {
    const gated: Curriculum = {
      id: "tiny-dag",
      name: "Tiny DAG",
      description: "Test gating",
      stages: [
        { id: "s1", name: "Stage 1", cardCount: 20 },
        { id: "s2", name: "Stage 2", cardCount: 20, requires: ["s1"] },
      ],
    };
    const res = runSimulation(gated, "fsrs6", {
      days: 30,
      newPerDay: 5,
      unlockCoverage: 0.8,
      unlockAccuracy: 0.75,
      seed: 7,
    });
    const s1Unlock = res.unlockEvents.find((e) => e.stageId === "s1");
    const s2Unlock = res.unlockEvents.find((e) => e.stageId === "s2");
    expect(s1Unlock?.day).toBe(1);
    expect(s2Unlock).toBeDefined();
    expect(s2Unlock!.day).toBeGreaterThan(3);
  });

  it("enforces daily review cap and records backlog carryover", () => {
    const core = getPreset("core-2k-jp")!;
    const res = runSimulation(core, "leitner", {
      days: 60,
      newPerDay: 30,
      reviewCap: 35,
      burnoutThreshold: 40,
      seed: 42,
    });
    for (const p of res.daily) {
      expect(p.reviews).toBeLessThanOrEqual(35);
    }
    expect(res.kpis.maxBacklog).toBeGreaterThan(0);
    expect(res.kpis.burnoutDays).toBeGreaterThan(0);
  });

  it("higher target retention yields higher review load than lower target retention", () => {
    const kana = getPreset("kana-spiral")!;
    const lowR = runSimulation(kana, "fsrs6", { days: 120, targetRetention: 0.8, seed: 42 });
    const highR = runSimulation(kana, "fsrs6", { days: 120, targetRetention: 0.95, seed: 42 });
    expect(highR.kpis.totalReviews).toBeGreaterThan(lowR.kpis.totalReviews);
  });

  it("compares FSRS-6, SM-2, and Leitner and exports table, csv, json, svg", () => {
    const kana = getPreset("kana-spiral")!;
    const cmp = compareAlgorithms(kana, ["fsrs6", "sm2", "leitner"], {
      days: 120,
      targetRetention: 0.9,
      seed: 42,
    });
    expect(cmp.algorithms).toEqual(["fsrs6", "sm2", "leitner"]);
    expect(cmp.results.fsrs6?.daily).toHaveLength(120);
    expect(cmp.results.sm2?.daily).toHaveLength(120);
    expect(cmp.results.leitner?.daily).toHaveLength(120);

    const table = formatTable(cmp);
    expect(table).toContain("FSRS-6");
    expect(table).toContain("SM-2");
    expect(table).toContain("Leitner");

    const csv = formatCsv(cmp);
    expect(csv.trim().split("\n")).toHaveLength(1 + 120 * 3);

    const json = JSON.parse(formatJson(cmp)) as { curriculum: { id: string } };
    expect(json.curriculum.id).toBe("kana-spiral");

    const svg = formatSvg(cmp);
    expect(svg).toContain("<svg");
    expect(svg).toContain("#24406A");
    expect(svg).toContain("#B37419");
    expect(svg).toContain("#6B7280");
    expect(svg).toContain("</svg>");
  });
});
