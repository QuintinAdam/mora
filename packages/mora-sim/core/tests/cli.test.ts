// SPDX-License-Identifier: MIT
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
    execFileSync("pnpm", ["exec", "tsup"], { cwd: pkgRoot, stdio: "pipe" });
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

  it("supports --help, --version, --flag=value, and local file precedence", () => {
    expect(runCli(["--help"])).toContain("--version");
    expect(runCli(["--version"]).trim()).toMatch(/^@mora-jp\/sim \d+\.\d+\.\d+/);

    const eqOut = runCli([
      "run",
      "kana-spiral",
      "--days=20",
      "--seed=0",
      "--compare=sm2",
      "--format=json",
    ]);
    const parsed = JSON.parse(eqOut) as { options: { days: number; seed: number }; algorithms: string[] };
    expect(parsed.options.days).toBe(20);
    expect(parsed.options.seed).toBe(0);
    expect(parsed.algorithms).toEqual(["fsrs6", "sm2"]);

    // Local file named after a preset takes precedence when it actually exists
    const shadowFile = join(tempDir, "kana-spiral");
    writeFileSync(
      shadowFile,
      `id: local-shadow\nname: Local Shadow\nstages:\n  - id: only\n    name: Only\n    cardCount: 7\n`,
      "utf8",
    );
    const shadowOut = execFileSync(
      process.execPath,
      [cliPath, "run", "kana-spiral", "--days=5", "--format=json"],
      { cwd: tempDir, encoding: "utf8" },
    );
    const shadowJson = JSON.parse(shadowOut) as { curriculum: { id: string } };
    expect(shadowJson.curriculum.id).toBe("local-shadow");
  });

  it("exits non-zero on invalid flags, malformed numbers, empty weights/compare, and missing files", () => {
    const badInvocations = [
      ["run", "kana-spiral", "--unknown"],
      ["run", "kana-spiral", "--days", "abc"],
      ["run", "kana-spiral", "--days", "--format", "json"],
      ["run", "kana-spiral", "--days="],
      ["run", "kana-spiral", "--seed", "abc"],
      ["run", "kana-spiral", "--seed", "-1"],
      ["run", "kana-spiral", "--compare", ""],
      ["run", "kana-spiral", "--compare", "sm2,"],
      ["run", "kana-spiral", "--weights", "1,,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20"],
      ["run", join(tempDir, "does-not-exist.yml")],
    ];
    for (const args of badInvocations) {
      expect(() => runCli(args)).toThrow();
    }
  });
});
