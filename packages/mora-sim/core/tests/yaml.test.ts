// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { loadCurriculumFromString, validateCurriculum, validateCurriculumString } from "../src/yaml.js";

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

  it("rejects prototype pollution keys in YAML and JSON", () => {
    const protoYaml = `id: bad\nname: Bad\n__proto__:\n  polluted: true\nstages:\n  - id: s1\n    name: S1\n    cardCount: 5\n`;
    expect(validateCurriculumString(protoYaml).valid).toBe(false);
    expect(validateCurriculumString(protoYaml).errors[0].message).toContain("__proto__");

    const ctorYaml = `id: bad\nname: Bad\nstages:\n  - id: s1\n    name: S1\n    cardCount: 5\n    constructor: bad\n`;
    expect(validateCurriculumString(ctorYaml).valid).toBe(false);

    const protoJson = `{"id":"bad","name":"Bad","prototype":{},"stages":[{"id":"s1","name":"S1","cardCount":5}]}`;
    expect(validateCurriculumString(protoJson).valid).toBe(false);
    expect(validateCurriculumString(protoJson).errors[0].message).toContain("prototype");
  });

  it("rejects tab indentation, unclosed flow arrays, and malformed double-quoted escapes", () => {
    const tabs = `id: tab\nname: Tab\nstages:\n\t- id: s1\n\t  name: S1\n\t  cardCount: 5\n`;
    const rTabs = validateCurriculumString(tabs);
    expect(rTabs.valid).toBe(false);
    expect(rTabs.errors[0].message).toMatch(/tab.*line 4/i);

    const unclosed = `id: u\nname: U\nstages:\n  - id: s1\n    name: S1\n    cardCount: 5\n    requires: [a, b\n`;
    const rUnclosed = validateCurriculumString(unclosed);
    expect(rUnclosed.valid).toBe(false);
    expect(rUnclosed.errors[0].message).toMatch(/unclosed flow/i);

    const badEscape = `id: e\nname: "Bad\\qEscape"\nstages:\n  - id: s1\n    name: S1\n    cardCount: 5\n`;
    const rEsc = validateCurriculumString(badEscape);
    expect(rEsc.valid).toBe(false);
    expect(rEsc.errors[0].message).toMatch(/escape/i);
  });

  it("enforces MAX_DEPTH, MAX_TOTAL_CARDS, numeric finiteness, and field types", () => {
    let deepJson = '{"leaf":1}';
    for (let i = 0; i < 70; i++) deepJson = `{"a":${deepJson}}`;
    expect(validateCurriculumString(deepJson).valid).toBe(false);
    expect(validateCurriculumString(deepJson).errors[0].message).toMatch(/depth/i);

    let deepYaml = "id: d\nname: D\nmeta:\n";
    for (let i = 0; i < 70; i++) deepYaml += `${"  ".repeat(i + 1)}k${i}:\n`;
    deepYaml += `${"  ".repeat(71)}leaf: 1\n`;
    expect(validateCurriculumString(deepYaml).valid).toBe(false);
    expect(validateCurriculumString(deepYaml).errors[0].message).toMatch(/depth/i);

    const tooManyCards = JSON.stringify({
      id: "huge",
      name: "Huge",
      stages: [
        { id: "s1", name: "S1", cardCount: 60_000 },
        { id: "s2", name: "S2", cardCount: 50_000 },
      ],
    });
    const rHuge = validateCurriculumString(tooManyCards);
    expect(rHuge.valid).toBe(false);
    expect(rHuge.errors.some((e) => e.message.includes("100000"))).toBe(true);

    const badFields = validateCurriculumString(
      JSON.stringify({
        id: "f",
        name: "F",
        domain: 123,
        defaultUnlockCoverage: 1.5,
        secondsPerReview: Number.POSITIVE_INFINITY,
        stages: [{ name: "", cardCount: 0, description: 42 }],
      }),
    );
    expect(badFields.valid).toBe(false);
    expect(badFields.errors.some((e) => e.path === "domain")).toBe(true);
    expect(badFields.errors.some((e) => e.path === "defaultUnlockCoverage")).toBe(true);
    expect(badFields.errors.some((e) => e.path === "stages[0].id")).toBe(true);
    expect(badFields.errors.some((e) => e.path === "stages[0].name")).toBe(true);
    expect(badFields.errors.some((e) => e.path === "stages[0].cardCount")).toBe(true);
    expect(badFields.errors.some((e) => e.path === "stages[0].description")).toBe(true);

    const nonFinite = validateCurriculum({
      id: "nf",
      name: "NonFinite",
      secondsPerReview: Number.NaN,
      secondsPerNew: Number.POSITIVE_INFINITY,
      defaultUnlockAccuracy: Number.NaN,
      defaultUnlockCoverage: Number.POSITIVE_INFINITY,
      stages: [{ id: "s1", name: "S1", cardCount: 5, difficulty: Number.NaN }],
    });
    expect(nonFinite.valid).toBe(false);
    expect(nonFinite.errors.some((e) => e.path === "secondsPerReview")).toBe(true);
    expect(nonFinite.errors.some((e) => e.path === "secondsPerNew")).toBe(true);
    expect(nonFinite.errors.some((e) => e.path === "defaultUnlockAccuracy")).toBe(true);
    expect(nonFinite.errors.some((e) => e.path === "defaultUnlockCoverage")).toBe(true);
    expect(nonFinite.errors.some((e) => e.path === "stages[0].difficulty")).toBe(true);
  });

  it("handles deep acyclic DAG iteratively and avoids duplicate self-cycle errors", () => {
    const stages = Array.from({ length: 500 }, (_, i) => ({
      id: `s${i}`,
      name: `Stage ${i}`,
      cardCount: 1,
      ...(i > 0 ? { requires: [`s${i - 1}`] } : {}),
    }));
    const res = validateCurriculumString(
      JSON.stringify({ id: "deep-dag", name: "Deep DAG", stages }),
    );
    expect(res.valid).toBe(true);

    const selfCycle = JSON.stringify({
      id: "self",
      name: "Self",
      stages: [{ id: "a", name: "A", cardCount: 5, requires: ["a"] }],
    });
    const rSelf = validateCurriculumString(selfCycle);
    expect(rSelf.valid).toBe(false);
    expect(rSelf.errors.filter((e) => e.message.toLowerCase().includes("cycle"))).toHaveLength(1);
  });
});
