// SPDX-License-Identifier: MIT
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assertWeights } from "./fsrs6.js";
import { formatCsv, formatJson, formatSvg, formatTable } from "./format.js";
import { getPreset, listPresets, totalCardsInCurriculum } from "./presets.js";
import { compareAlgorithms } from "./simulator.js";
import type { AlgorithmName, Curriculum, SimulationOptions } from "./types.js";
import { loadCurriculumFromString, validateCurriculumString } from "./yaml.js";

function readPackageVersion(): string {
  const pkgPath = resolve(dirname(fileURLToPath(import.meta.url)), "../package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: string };
  return pkg.version ?? "0.0.0";
}

function printHelp(): void {
  console.log(`mora-sim — FSRS-6 / SM-2 / Leitner Curriculum Workload Simulator

Usage:
  mora-sim run <preset|file.yml> [options]
  mora-sim presets
  mora-sim validate <file.yml>

Options:
  --days <n>               Number of simulation days (default: 180)
  --new-per-day <n>        New cards introduced per day (default: 15)
  --target-retention <r>   FSRS-6 desired retention 0.70–0.99 (default: 0.90)
  --accuracy <m>           Learner accuracy multiplier (default: 1.0)
  --review-cap <n>         Daily review cap with backlog carryover (default: 200)
  --burnout <n>            Burnout spike threshold (default: 120)
  --unlock-accuracy <r>    DAG prerequisite gate retention threshold (default: 0.85)
  --compare <algos>        Additional algorithms: sm2,leitner (default: none)
  --weights <w0,...,w20>   Custom 21-param FSRS-6 weights (comma-separated or JSON array)
  --seed <n>               Deterministic non-negative integer PRNG seed (default: 42)
  --format <fmt>           Output format: table | json | csv | svg (default: table)
  -v, --version            Show CLI version
  -h, --help               Show this help text
`);
}

function parseStrictNumber(raw: string, flag: string): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`Invalid numeric value for ${flag}: "${raw}".`);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid numeric value for ${flag}: "${raw}".`);
  }
  return num;
}

function parseStrictSeed(raw: string): number {
  const num = parseStrictNumber(raw, "--seed");
  if (!Number.isInteger(num) || num < 0 || num > 0xffffffff) {
    throw new Error(`--seed must be an integer in 0..4294967295, got "${raw}".`);
  }
  return num;
}

function parseWeightsFlag(raw: string): number[] {
  const trimmed = raw.trim();
  let nums: unknown[];
  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) {
      throw new Error("--weights JSON value must be an array of 21 numbers.");
    }
    nums = parsed;
  } else {
    const parts = trimmed.split(",");
    if (parts.some((s) => s.trim() === "")) {
      throw new Error("--weights contains an empty entry.");
    }
    nums = parts.map((s) => Number(s.trim()));
  }
  if (nums.length !== 21 || nums.some((n) => typeof n !== "number" || !Number.isFinite(n))) {
    throw new Error(`--weights requires exactly 21 finite numbers, got ${nums.length}.`);
  }
  assertWeights(nums as number[]);
  return nums as number[];
}

function loadTarget(target: string): Curriculum {
  const fullPath = resolve(target);
  if (existsSync(fullPath) && statSync(fullPath).isFile()) {
    return loadCurriculumFromString(readFileSync(fullPath, "utf8"));
  }
  const preset = getPreset(target);
  if (preset) return preset;
  if (!existsSync(fullPath)) {
    throw new Error(`Preset or curriculum file not found: ${target}`);
  }
  return loadCurriculumFromString(readFileSync(fullPath, "utf8"));
}

function main(argv: string[]): void {
  const args = argv.slice(2);
  if (args.length === 0 || args[0] === "-h" || args[0] === "--help") {
    printHelp();
    process.exit(0);
  }
  if (args[0] === "-v" || args[0] === "--version") {
    console.log(`@mora-jp/sim ${readPackageVersion()}`);
    process.exit(0);
  }

  const cmd = args[0];

  if (cmd === "presets") {
    if (args.length > 1) {
      throw new Error(`Unexpected argument for 'presets': ${args[1]}`);
    }
    const presets = listPresets();
    console.log("Built-in Mora Sim curricula:\n");
    for (const p of presets) {
      const total = totalCardsInCurriculum(p);
      console.log(`  ${p.id.padEnd(14)} ${String(p.stages.length).padStart(2)} stages · ${String(total).padStart(5)} cards — ${p.name}`);
      console.log(`  ${"".padEnd(14)} ${p.description}\n`);
    }
    return;
  }

  if (cmd === "validate") {
    const file = args[1];
    if (!file) {
      console.error("Error: missing curriculum file path. Usage: mora-sim validate <file.yml>");
      process.exit(1);
    }
    if (args.length > 2) {
      throw new Error(`Unexpected argument for 'validate': ${args[2]}`);
    }
    const content = readFileSync(resolve(file), "utf8");
    try {
      const curriculum = loadCurriculumFromString(content);
      console.log(
        `VALID: ${curriculum.id} (${curriculum.stages.length} stages, ${totalCardsInCurriculum(curriculum)} cards, DAG acyclic)`,
      );
      return;
    } catch {
      const validation = validateCurriculumString(content);
      console.error(`INVALID: ${file}`);
      for (const err of validation.errors) {
        console.error(`  - ${err.path}: ${err.message}`);
      }
      process.exit(1);
    }
  }

  if (cmd === "run") {
    const target = args[1];
    if (!target || target.startsWith("-")) {
      if (target === "-h" || target === "--help") {
        printHelp();
        return;
      }
      if (target === "-v" || target === "--version") {
        console.log(`@mora-jp/sim ${readPackageVersion()}`);
        return;
      }
      console.error("Error: missing preset or curriculum file. Usage: mora-sim run <preset|file.yml>");
      process.exit(1);
    }

    const opts: SimulationOptions = {};
    const algorithms: AlgorithmName[] = ["fsrs6"];
    let format: "table" | "json" | "csv" | "svg" = "table";

    for (let i = 2; i < args.length; i++) {
      const rawArg = args[i];
      if (rawArg === "-h" || rawArg === "--help") {
        printHelp();
        return;
      }
      if (rawArg === "-v" || rawArg === "--version") {
        console.log(`@mora-jp/sim ${readPackageVersion()}`);
        return;
      }

      const eqIdx = rawArg.startsWith("--") ? rawArg.indexOf("=") : -1;
      const flag = eqIdx !== -1 ? rawArg.slice(0, eqIdx) : rawArg;
      const inlineValue = eqIdx !== -1 ? rawArg.slice(eqIdx + 1) : undefined;
      const readVal = (): string => {
        if (inlineValue !== undefined) return inlineValue;
        const val = args[++i];
        if (val === undefined || val.startsWith("--")) {
          throw new Error(`Missing value for ${flag}.`);
        }
        return val;
      };

      if (flag === "--days") {
        opts.days = parseStrictNumber(readVal(), flag);
      } else if (flag === "--new-per-day") {
        opts.newPerDay = parseStrictNumber(readVal(), flag);
      } else if (flag === "--target-retention") {
        opts.targetRetention = parseStrictNumber(readVal(), flag);
      } else if (flag === "--accuracy") {
        opts.accuracy = parseStrictNumber(readVal(), flag);
      } else if (flag === "--review-cap") {
        opts.reviewCap = parseStrictNumber(readVal(), flag);
      } else if (flag === "--burnout") {
        opts.burnoutThreshold = parseStrictNumber(readVal(), flag);
      } else if (flag === "--unlock-accuracy") {
        opts.unlockAccuracy = parseStrictNumber(readVal(), flag);
      } else if (flag === "--seed") {
        opts.seed = parseStrictSeed(readVal());
      } else if (flag === "--weights") {
        opts.weights = parseWeightsFlag(readVal());
      } else if (flag === "--compare") {
        const rawCompare = readVal().trim();
        if (!rawCompare) {
          throw new Error("--compare requires one or more algorithms (fsrs6, sm2, leitner).");
        }
        const list = rawCompare.split(",").map((s) => s.trim().toLowerCase());
        if (list.some((s) => s === "")) {
          throw new Error("--compare contains an empty algorithm entry.");
        }
        for (const item of list) {
          if (item === "fsrs6" || item === "sm2" || item === "leitner") {
            if (!algorithms.includes(item)) algorithms.push(item);
          } else {
            throw new Error(`Unknown algorithm '${item}'. Expected fsrs6, sm2, or leitner.`);
          }
        }
      } else if (flag === "--format") {
        const fmt = readVal().trim().toLowerCase();
        if (fmt === "table" || fmt === "json" || fmt === "csv" || fmt === "svg") {
          format = fmt;
        } else {
          throw new Error(`Unknown format '${fmt}'. Expected table, json, csv, or svg.`);
        }
      } else {
        throw new Error(`Unknown flag: ${rawArg}`);
      }
    }

    const curriculum = loadTarget(target);
    const comparison = compareAlgorithms(curriculum, algorithms, opts);

    if (format === "table") console.log(formatTable(comparison));
    else if (format === "json") console.log(formatJson(comparison));
    else if (format === "csv") process.stdout.write(formatCsv(comparison));
    else console.log(formatSvg(comparison));
    return;
  }

  console.error(`Unknown command: ${cmd}. Run 'mora-sim --help' for usage.`);
  process.exit(1);
}

try {
  main(process.argv);
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
