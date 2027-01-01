// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import {
  DEFAULT_LEITNER_SCHEDULE,
  SEVEN_BOX_LEITNER_SCHEDULE,
  createLeitnerCard,
  reviewLeitnerCard,
} from "../src/leitner.js";
import { SM2_INITIAL_EASE, SM2_MIN_EASE, createSm2Card, reviewSm2Card } from "../src/sm2.js";

describe("SM-2 scheduler", () => {
  it("progresses 1 -> 6 -> round(6 * EF) on consecutive Good ratings", () => {
    let c = createSm2Card("a");
    expect(c.easeFactor).toBe(SM2_INITIAL_EASE);

    const r1 = reviewSm2Card(c, 3, 0);
    expect(r1.interval).toBe(1);
    expect(r1.card.repetitions).toBe(1);

    const r2 = reviewSm2Card(r1.card, 3, 1);
    expect(r2.interval).toBe(6);
    expect(r2.card.repetitions).toBe(2);

    const r3 = reviewSm2Card(r2.card, 3, 7);
    expect(r3.interval).toBe(15); // round(6 * 2.5)
    expect(r3.card.repetitions).toBe(3);
  });

  it("resets repetitions and increments lapses on Again, flooring easeFactor at 1.3", () => {
    let c = createSm2Card("b");
    for (let i = 0; i < 10; i++) {
      c = reviewSm2Card(c, 1, i).card;
    }
    expect(c.repetitions).toBe(0);
    expect(c.lapses).toBe(10);
    expect(c.easeFactor).toBe(SM2_MIN_EASE);
  });

  it("gives Easy a 1.3x interval bonus", () => {
    const c = reviewSm2Card(reviewSm2Card(createSm2Card("c"), 3, 0).card, 3, 1).card;
    const good = reviewSm2Card(c, 3, 7);
    const easy = reviewSm2Card(c, 4, 7);
    expect(easy.interval).toBeGreaterThan(good.interval);
  });
});

describe("Leitner scheduler", () => {
  it("advances boxes with default 5-box schedule [1, 2, 4, 8, 16]", () => {
    expect(DEFAULT_LEITNER_SCHEDULE).toEqual([1, 2, 4, 8, 16]);
    let c = createLeitnerCard("l1");

    const r1 = reviewLeitnerCard(c, 3, 0);
    expect(r1.card.box).toBe(1);
    expect(r1.interval).toBe(2);

    const r2 = reviewLeitnerCard(r1.card, 3, 2);
    expect(r2.card.box).toBe(2);
    expect(r2.interval).toBe(4);

    // Easy advances 2 boxes and clamps to top box
    const r3 = reviewLeitnerCard(r2.card, 4, 6);
    expect(r3.card.box).toBe(4);
    expect(r3.interval).toBe(16);

    // Again resets to box 0
    const r4 = reviewLeitnerCard(r3.card, 1, 22);
    expect(r4.card.box).toBe(0);
    expect(r4.interval).toBe(1);
    expect(r4.card.lapses).toBe(1);
  });

  it("supports configurable 7-box schedule", () => {
    let c = createLeitnerCard("l7");
    for (let i = 0; i < 6; i++) {
      c = reviewLeitnerCard(c, 3, i, SEVEN_BOX_LEITNER_SCHEDULE).card;
    }
    expect(c.box).toBe(6);
    expect(c.lastInterval).toBe(64);
  });

  it("throws on empty schedule", () => {
    expect(() => reviewLeitnerCard(createLeitnerCard("x"), 3, 0, [])).toThrow();
  });
});
