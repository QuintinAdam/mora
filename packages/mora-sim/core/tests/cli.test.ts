// SPDX-License-Identifier: MIT
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_FSRS6_WEIGHTS } from "../src/fsrs6.js";

const pkgRoot = resolve(import.meta.dirname, "..");
const cliPath = resolve(pkgRoot, "dist/cli.js");
let tempDir = "";

function runCli(args: string[]): string {
  return execFileSync(process.execPath, [cliPath, ...args], {
    cwd: pkgRoot,
    encoding: "utf8",
  });
}

describe("mora-sim CLI", () => {
  beforeAll(() => {
    if (!existsSync(cliPath)) {
      execFileSync("npx", ["tsup"], { cwd: pkgRoot, stdio: "pipe" });
    }
    tempDir = mkdtempSync(join(tmpdir(), "mora-sim-cli-"));
  });

  afterAll(() => {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  it("lists built-in presets", () => {
    const out = runCli(["presets"]);
    expect(out).toContain("kana-spiral");
    expect(out).toContain("core-2k-jp");
    expect(out).toContain("kanji-dag");
    expect(out).toContain("medical-cert");
  });

  it("runs table, json, csv, and svg formats with custom weights", () => {
    const table = runCli([
      "run",
      "kana-spiral",
      "--days",
      "60",
      "--target-retention",
      "0.90",
      "--compare",
      "sm2,leitner",
      "--weights",
      DEFAULT_FSRS6_WEIGHTS.join(","),
    ]);
    expect(table).toContain("FSRS-6");
    expect(table).toContain("SM-2");
    expect(table).toContain("Leitner");

    const json = JSON.parse(
      runCli(["run", "kana-spiral", "--days", "30", "--format", "json"]),
    ) as { curriculum: { id: string }; results: { fsrs6: { kpis: { totalCards: number } } } };
    expect(json.curriculum.id).toBe("kana-spiral");
    expect(json.results.fsrs6.kpis.totalCards).toBe(240);

    const csv = runCli(["run", "kana-spiral", "--days", "15", "--format", "csv"]);
    expect(csv.trim().split("\n")).toHaveLength(16);

    const svg = runCli(["run", "kana-spiral", "--days", "30", "--format", "svg"]);
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
  });

  it("validates valid and rejects cyclic YAML files", () => {
    const validFile = join(tempDir, "valid.yml");
    writeFileSync(
      validFile,
      `id: ok\nname: Valid\nstages:\n  - id: s1\n    name: S1\n    cardCount: 10\n  - id: s2\n    name: S2\n    cardCount: 15\n    requires: [s1]\n`,
      "utf8",
    );
    expect(runCli(["validate", validFile])).toContain("VALID: ok");

    const cycleFile = join(tempDir, "cycle.yml");
    writeFileSync(
      cycleFile,
      `id: bad\nname: Bad\nstages:\n  - id: a\n    name: A\n    cardCount: 10\n    requires: [b]\n  - id: b\n    name: B\n    cardCount: 10\n    requires: [a]\n`,
      "utf8",
    );
    expect(() => runCli(["validate", cycleFile])).toThrow();
  });
});
