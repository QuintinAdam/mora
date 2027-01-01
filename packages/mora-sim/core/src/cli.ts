// SPDX-License-Identifier: MIT
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatCsv, formatJson, formatSvg, formatTable } from "./format.js";
import { getPreset, listPresets, totalCardsInCurriculum } from "./presets.js";
import { compareAlgorithms } from "./simulator.js";
import type { AlgorithmName, Curriculum, SimulationOptions } from "./types.js";
import { loadCurriculumFromString, validateCurriculumString } from "./yaml.js";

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
  --seed <n>               Deterministic PRNG seed (default: 42)
  --format <fmt>           Output format: table | json | csv | svg (default: table)
  -h, --help               Show this help text
`);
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
    nums = trimmed.split(",").map((s) => Number(s.trim()));
  }
  if (nums.length !== 21 || nums.some((n) => typeof n !== "number" || !Number.isFinite(n))) {
    throw new Error(`--weights requires exactly 21 finite numbers, got ${nums.length}.`);
  }
  return nums as number[];
}

function parseFlagValue(args: string[], i: number, flag: string): string {
  const val = args[i + 1];
  if (val === undefined) {
    throw new Error(`Missing value for ${flag}.`);
  }
  return val;
}

function loadTarget(target: string): Curriculum {
  const preset = getPreset(target);
  if (preset) return preset;
  const fullPath = resolve(target);
  const content = readFileSync(fullPath, "utf8");
  return loadCurriculumFromString(content);
}

function main(argv: string[]): void {
  const args = argv.slice(2);
  if (args.length === 0 || args[0] === "-h" || args[0] === "--help") {
    printHelp();
    process.exit(0);
  }

  const cmd = args[0];

  if (cmd === "presets") {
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
    const content = readFileSync(resolve(file), "utf8");
    const validation = validateCurriculumString(content);
    if (validation.valid) {
      const curriculum = loadCurriculumFromString(content);
      console.log(
        `VALID: ${curriculum.id} (${curriculum.stages.length} stages, ${totalCardsInCurriculum(curriculum)} cards, DAG acyclic)`,
      );
      return;
    }
    console.error(`INVALID: ${file}`);
    for (const err of validation.errors) {
      console.error(`  - ${err.path}: ${err.message}`);
    }
    process.exit(1);
  }

  if (cmd === "run") {
    const target = args[1];
    if (!target) {
      console.error("Error: missing preset or curriculum file. Usage: mora-sim run <preset|file.yml>");
      process.exit(1);
    }

    const opts: SimulationOptions = {};
    const algorithms: AlgorithmName[] = ["fsrs6"];
    let format: "table" | "json" | "csv" | "svg" = "table";

    for (let i = 2; i < args.length; i++) {
      const arg = args[i];
      if (arg === "--days") {
        opts.days = Number(parseFlagValue(args, i++, arg));
      } else if (arg === "--new-per-day") {
        opts.newPerDay = Number(parseFlagValue(args, i++, arg));
      } else if (arg === "--target-retention") {
        opts.targetRetention = Number(parseFlagValue(args, i++, arg));
      } else if (arg === "--accuracy") {
        opts.accuracy = Number(parseFlagValue(args, i++, arg));
      } else if (arg === "--review-cap") {
        opts.reviewCap = Number(parseFlagValue(args, i++, arg));
      } else if (arg === "--burnout") {
        opts.burnoutThreshold = Number(parseFlagValue(args, i++, arg));
      } else if (arg === "--unlock-accuracy") {
        opts.unlockAccuracy = Number(parseFlagValue(args, i++, arg));
      } else if (arg === "--seed") {
        opts.seed = Number(parseFlagValue(args, i++, arg));
      } else if (arg === "--weights") {
        opts.weights = parseWeightsFlag(parseFlagValue(args, i++, arg));
      } else if (arg === "--compare") {
        const list = parseFlagValue(args, i++, arg)
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        for (const item of list) {
          if (item === "fsrs6" || item === "sm2" || item === "leitner") {
            if (!algorithms.includes(item)) algorithms.push(item);
          } else {
            throw new Error(`Unknown algorithm '${item}'. Expected fsrs6, sm2, or leitner.`);
          }
        }
      } else if (arg === "--format") {
        const fmt = parseFlagValue(args, i++, arg).toLowerCase();
        if (fmt === "table" || fmt === "json" || fmt === "csv" || fmt === "svg") {
          format = fmt;
        } else {
          throw new Error(`Unknown format '${fmt}'. Expected table, json, csv, or svg.`);
        }
      } else if (arg === "-h" || arg === "--help") {
        printHelp();
        return;
      } else {
        throw new Error(`Unknown flag: ${arg}`);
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
