// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { loadCurriculumFromString, validateCurriculumString } from "../src/yaml.js";

describe("YAML/JSON curriculum loader & validator", () => {
  it("parses valid YAML with comments, inline arrays, and block objects", () => {
    const yaml = `
# Sample clean-room curriculum
id: sample-jp
name: "Sample Japanese Deck"
description: Small test manifest
seconds_per_review: 6.5
seconds_per_new: 18
stages:
  - id: basics
    name: Basics
    card_count: 30
    difficulty: 0.9
  - id: next
    name: Next Stage
    cardCount: 40
    requires: [basics]
    difficulty: 1.1
  - id: final
    name: Final Stage
    cards: 25
    requires:
      - next
`;
    const c = loadCurriculumFromString(yaml);
    expect(c.id).toBe("sample-jp");
    expect(c.secondsPerReview).toBe(6.5);
    expect(c.stages).toHaveLength(3);
    expect(c.stages[2].requires).toEqual(["next"]);
    expect(c.stages[2].cardCount).toBe(25);
  });

  it("parses valid JSON curriculum directly", () => {
    const json = JSON.stringify({
      id: "json-deck",
      name: "JSON Deck",
      stages: [{ id: "only", name: "Only", cardCount: 15 }],
    });
    const c = loadCurriculumFromString(json);
    expect(c.id).toBe("json-deck");
    expect(c.stages[0].cardCount).toBe(15);
  });

  it("detects direct self-cycle and multi-node DAG cycles", () => {
    const selfCycle = `
id: bad-self
name: Bad Self
stages:
  - id: a
    name: A
    cardCount: 10
    requires: [a]
`;
    const r1 = validateCurriculumString(selfCycle);
    expect(r1.valid).toBe(false);
    expect(r1.errors.some((e) => e.message.toLowerCase().includes("cycle"))).toBe(true);

    const threeCycle = `
id: bad-cycle
name: Bad Cycle
stages:
  - id: a
    name: A
    cardCount: 10
    requires: [c]
  - id: b
    name: B
    cardCount: 10
    requires: [a]
  - id: c
    name: C
    cardCount: 10
    requires: [b]
`;
    const r2 = validateCurriculumString(threeCycle);
    expect(r2.valid).toBe(false);
    expect(r2.errors.some((e) => e.message.includes("cycle"))).toBe(true);
  });

  it("rejects unknown prerequisites, duplicate IDs, and non-positive cardCount", () => {
    const bad = `
id: invalid-refs
name: Invalid Refs
stages:
  - id: a
    name: A
    cardCount: 0
    requires: [missing-stage]
  - id: a
    name: Duplicate
    cardCount: 10
`;
    const res = validateCurriculumString(bad);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.message.includes("positive integer"))).toBe(true);
    expect(res.errors.some((e) => e.message.includes("unknown stage"))).toBe(true);
    expect(res.errors.some((e) => e.message.includes("Duplicate stage id"))).toBe(true);
  });
});
