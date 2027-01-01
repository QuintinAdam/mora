// SPDX-License-Identifier: MIT
import type { Curriculum, StageDefinition, ValidationIssue, ValidationResult } from "./types.js";

/**
 * Clean, zero-dependency YAML subset parser tailored for Mora curriculum manifests.
 * Supports:
 * - Comments (`# ...`) and blank lines
 * - Mappings (`key: value`, nested mappings via indentation)
 * - Block sequences (`- value` and `- key: value` object entries)
 * - Flow sequences (`[a, b, c]`)
 * - Quoted strings (`"..."`, `'...'`), numbers, booleans, null
 * - Direct JSON documents (since JSON is valid YAML 1.2)
 */
interface TokenLine {
  indent: number;
  content: string;
  lineNo: number;
}

function stripComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "\\" && inDouble) {
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (ch === "#" && !inSingle && !inDouble) {
      // Only treat # as comment at start of line or preceded by whitespace
      if (i === 0 || line[i - 1] === " " || line[i - 1] === "\t") {
        return line.slice(0, i);
      }
    }
  }
  return line;
}

function tokenizeYaml(source: string): TokenLine[] {
  const rawLines = source.replace(/\r\n/g, "\n").split("\n");
  const tokens: TokenLine[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const withoutComment = stripComment(rawLines[i]).trimEnd();
    if (!withoutComment.trim()) continue;
    const indentMatch = withoutComment.match(/^[ ]*/);
    const indent = indentMatch ? indentMatch[0].length : 0;
    const content = withoutComment.slice(indent);
    if (content === "---" || content === "...") continue;
    tokens.push({ indent, content, lineNo: i + 1 });
  }
  return tokens;
}

function parseScalar(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "null" || trimmed === "~") return null;
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    const items: unknown[] = [];
    let current = "";
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch === "\\" && inDouble && i + 1 < inner.length) {
        current += ch + inner[i + 1];
        i++;
        continue;
      }
      if (ch === "'" && !inDouble) inSingle = !inSingle;
      else if (ch === '"' && !inSingle) inDouble = !inDouble;
      else if (ch === "," && !inSingle && !inDouble) {
        items.push(parseScalar(current));
        current = "";
        continue;
      }
      current += ch;
    }
    if (current.trim().length > 0) {
      items.push(parseScalar(current));
    }
    return items;
  }

  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }

  return trimmed;
}

function splitKeyValue(line: string): { key: string; rest: string } | null {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "\\" && inDouble) {
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === ":" && !inSingle && !inDouble) {
      const next = line[i + 1];
      if (next === undefined || next === " " || next === "\t") {
        const keyRaw = line.slice(0, i).trim();
        const key =
          (keyRaw.startsWith('"') && keyRaw.endsWith('"')) ||
          (keyRaw.startsWith("'") && keyRaw.endsWith("'"))
            ? keyRaw.slice(1, -1)
            : keyRaw;
        return { key, rest: line.slice(i + 1).trim() };
      }
    }
  }
  return null;
}

class YamlParser {
  private index = 0;
  constructor(private readonly lines: TokenLine[]) {}

  parse(): unknown {
    if (this.lines.length === 0) return {};
    return this.parseNode(this.lines[0].indent);
  }

  private peek(): TokenLine | undefined {
    return this.lines[this.index];
  }

  private parseNode(minIndent: number): unknown {
    const line = this.peek();
    if (!line || line.indent < minIndent) return null;
    if (line.content === "-" || line.content.startsWith("- ")) {
      return this.parseSequence(line.indent);
    }
    return this.parseMapping(line.indent);
  }

  private parseSequence(seqIndent: number): unknown[] {
    const result: unknown[] = [];
    while (this.index < this.lines.length) {
      const line = this.lines[this.index];
      if (line.indent < seqIndent) break;
      if (line.indent > seqIndent) {
        throw new Error(`Unexpected indentation at line ${line.lineNo}.`);
      }
      if (!(line.content === "-" || line.content.startsWith("- "))) break;

      const afterDash = line.content === "-" ? "" : line.content.slice(2).trim();
      this.index++;

      if (!afterDash) {
        const next = this.peek();
        if (next && next.indent > seqIndent) {
          result.push(this.parseNode(next.indent));
        } else {
          result.push(null);
        }
        continue;
      }

      const kv = splitKeyValue(afterDash);
      if (kv) {
        const obj: Record<string, unknown> = {};
        if (kv.rest === "") {
          const next = this.peek();
          if (next && next.indent > seqIndent) {
            obj[kv.key] = this.parseNode(next.indent);
          } else {
            obj[kv.key] = null;
          }
        } else {
          obj[kv.key] = parseScalar(kv.rest);
        }
        // Parse sibling keys indented deeper than the `-`
        const next = this.peek();
        if (next && next.indent > seqIndent) {
          const rest = this.parseMapping(next.indent);
          Object.assign(obj, rest);
        }
        result.push(obj);
      } else {
        result.push(parseScalar(afterDash));
      }
    }
    return result;
  }

  private parseMapping(mapIndent: number): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    while (this.index < this.lines.length) {
      const line = this.lines[this.index];
      if (line.indent < mapIndent) break;
      if (line.indent > mapIndent) {
        throw new Error(`Unexpected indentation at line ${line.lineNo}.`);
      }
      if (line.content === "-" || line.content.startsWith("- ")) break;

      const kv = splitKeyValue(line.content);
      if (!kv) {
        throw new Error(`Expected key: value pair at line ${line.lineNo}: "${line.content}"`);
      }
      this.index++;

      if (kv.rest === "") {
        const next = this.peek();
        if (next && next.indent > mapIndent) {
          result[kv.key] = this.parseNode(next.indent);
        } else if (next && next.indent === mapIndent && (next.content === "-" || next.content.startsWith("- "))) {
          result[kv.key] = this.parseSequence(next.indent);
        } else {
          result[kv.key] = null;
        }
      } else {
        result[kv.key] = parseScalar(kv.rest);
      }
    }
    return result;
  }
}

export function parseCurriculumYaml(source: string): unknown {
  const trimmed = source.trim();
  if (!trimmed) {
    throw new Error("Curriculum input is empty.");
  }
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return JSON.parse(trimmed) as unknown;
  }
  const tokens = tokenizeYaml(source);
  return new YamlParser(tokens).parse();
}

/**
 * Validate curriculum structure and DAG acyclicity (3-color DFS cycle detection).
 */
export function validateCurriculum(input: unknown): ValidationResult {
  const errors: ValidationIssue[] = [];

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      errors: [{ path: "$", message: "Curriculum must be a YAML/JSON object." }],
    };
  }

  const raw = input as Record<string, unknown>;

  if (typeof raw.id !== "string" || !raw.id.trim()) {
    errors.push({ path: "id", message: "Curriculum 'id' must be a non-empty string." });
  }
  if (typeof raw.name !== "string" || !raw.name.trim()) {
    errors.push({ path: "name", message: "Curriculum 'name' must be a non-empty string." });
  }
  if (raw.description !== undefined && typeof raw.description !== "string") {
    errors.push({ path: "description", message: "Curriculum 'description' must be a string." });
  }
  if (
    raw.secondsPerReview !== undefined &&
    (typeof raw.secondsPerReview !== "number" || raw.secondsPerReview <= 0)
  ) {
    errors.push({
      path: "secondsPerReview",
      message: "'secondsPerReview' must be a positive number.",
    });
  }
  if (
    raw.secondsPerNew !== undefined &&
    (typeof raw.secondsPerNew !== "number" || raw.secondsPerNew <= 0)
  ) {
    errors.push({
      path: "secondsPerNew",
      message: "'secondsPerNew' must be a positive number.",
    });
  }
  if (
    raw.defaultUnlockAccuracy !== undefined &&
    (typeof raw.defaultUnlockAccuracy !== "number" ||
      raw.defaultUnlockAccuracy <= 0 ||
      raw.defaultUnlockAccuracy > 1)
  ) {
    errors.push({
      path: "defaultUnlockAccuracy",
      message: "'defaultUnlockAccuracy' must be a number in (0, 1].",
    });
  }

  if (!Array.isArray(raw.stages) || raw.stages.length === 0) {
    errors.push({ path: "stages", message: "'stages' must be a non-empty array." });
    return { valid: false, errors };
  }

  const stageIds = new Set<string>();
  const adj = new Map<string, string[]>();

  raw.stages.forEach((entry, idx) => {
    const basePath = `stages[${idx}]`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push({ path: basePath, message: "Stage must be an object." });
      return;
    }
    const stage = entry as Record<string, unknown>;
    const id = stage.id;
    if (typeof id !== "string" || !id.trim()) {
      errors.push({ path: `${basePath}.id`, message: "Stage 'id' must be a non-empty string." });
      return;
    }
    if (stageIds.has(id)) {
      errors.push({ path: `${basePath}.id`, message: `Duplicate stage id '${id}'.` });
    } else {
      stageIds.add(id);
    }

    if (typeof stage.name !== "string" || !stage.name.trim()) {
      errors.push({ path: `${basePath}.name`, message: "Stage 'name' must be a non-empty string." });
    }

    if (
      typeof stage.cardCount !== "number" ||
      !Number.isInteger(stage.cardCount) ||
      stage.cardCount <= 0
    ) {
      errors.push({
        path: `${basePath}.cardCount`,
        message: "Stage 'cardCount' must be a positive integer.",
      });
    }

    if (
      stage.difficulty !== undefined &&
      (typeof stage.difficulty !== "number" || stage.difficulty < 0.3 || stage.difficulty > 3.0)
    ) {
      errors.push({
        path: `${basePath}.difficulty`,
        message: "Stage 'difficulty' must be a number between 0.3 and 3.0.",
      });
    }

    if (stage.requires !== undefined) {
      if (!Array.isArray(stage.requires)) {
        errors.push({
          path: `${basePath}.requires`,
          message: "Stage 'requires' must be an array of stage IDs.",
        });
      } else {
        const reqs: string[] = [];
        stage.requires.forEach((r, rIdx) => {
          if (typeof r !== "string" || !r.trim()) {
            errors.push({
              path: `${basePath}.requires[${rIdx}]`,
              message: "Prerequisite id must be a non-empty string.",
            });
          } else {
            reqs.push(r);
          }
        });
        adj.set(id, adj.has(id) ? [...adj.get(id)!, ...reqs] : reqs);
      }
    } else if (!adj.has(id)) {
      adj.set(id, []);
    }
  });

  // Verify prerequisite references exist
  for (const [id, reqs] of adj.entries()) {
    for (const req of reqs) {
      if (req === id) {
        errors.push({
          path: `stages.${id}.requires`,
          message: `Stage '${id}' cannot depend on itself (self-cycle).`,
        });
      } else if (!stageIds.has(req)) {
        errors.push({
          path: `stages.${id}.requires`,
          message: `Stage '${id}' requires unknown stage '${req}'.`,
        });
      }
    }
  }

  // 3-color DFS cycle detection (0=unvisited, 1=visiting, 2=visited)
  const color = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const reportedCycles = new Set<string>();

  const dfs = (node: string): void => {
    color.set(node, 1);
    stack.push(node);
    const neighbors = adj.get(node) ?? [];
    for (const next of neighbors) {
      if (!stageIds.has(next)) continue;
      const state = color.get(next) ?? 0;
      if (state === 1) {
        const cycleStart = stack.indexOf(next);
        const cycle = [...stack.slice(cycleStart), next].join(" -> ");
        if (!reportedCycles.has(cycle)) {
          reportedCycles.add(cycle);
          errors.push({
            path: "stages",
            message: `Prerequisite DAG cycle detected: ${cycle}`,
          });
        }
      } else if (state === 0) {
        dfs(next);
      }
    }
    stack.pop();
    color.set(node, 2);
  };

  for (const id of stageIds) {
    if ((color.get(id) ?? 0) === 0) {
      dfs(id);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Normalize camelCase or snake_case curriculum YAML/JSON keys into a typed Curriculum.
 */
function normalizeRawCurriculum(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const src = raw as Record<string, unknown>;
  const out: Record<string, unknown> = { ...src };

  if (out.secondsPerReview === undefined && src.seconds_per_review !== undefined) {
    out.secondsPerReview = src.seconds_per_review;
  }
  if (out.secondsPerNew === undefined && src.seconds_per_new !== undefined) {
    out.secondsPerNew = src.seconds_per_new;
  }
  if (out.defaultUnlockAccuracy === undefined && src.default_unlock_accuracy !== undefined) {
    out.defaultUnlockAccuracy = src.default_unlock_accuracy;
  }
  if (out.defaultUnlockCoverage === undefined && src.default_unlock_coverage !== undefined) {
    out.defaultUnlockCoverage = src.default_unlock_coverage;
  }
  if (out.description === undefined) {
    out.description = "";
  }
  if (Array.isArray(src.stages)) {
    out.stages = src.stages.map((s) => {
      if (!s || typeof s !== "object" || Array.isArray(s)) return s;
      const stage = { ...(s as Record<string, unknown>) };
      if (stage.cardCount === undefined && stage.card_count !== undefined) {
        stage.cardCount = stage.card_count;
      }
      if (stage.cardCount === undefined && stage.cards !== undefined) {
        stage.cardCount = stage.cards;
      }
      return stage;
    });
  }
  return out;
}

/**
 * Parse and validate a YAML/JSON curriculum string without throwing on schema errors.
 */
export function validateCurriculumString(source: string): ValidationResult {
  try {
    const parsed = normalizeRawCurriculum(parseCurriculumYaml(source));
    return validateCurriculum(parsed);
  } catch (err) {
    return {
      valid: false,
      errors: [{ path: "$", message: err instanceof Error ? err.message : String(err) }],
    };
  }
}

/**
 * Parse and validate a curriculum from a YAML or JSON string. Throws on invalid input.
 */
export function loadCurriculumFromString(source: string): Curriculum {
  const parsed = normalizeRawCurriculum(parseCurriculumYaml(source));
  const validation = validateCurriculum(parsed);
  if (!validation.valid) {
    const details = validation.errors.map((e) => `  - ${e.path}: ${e.message}`).join("\n");
    throw new Error(`Invalid curriculum:\n${details}`);
  }
  const c = parsed as Record<string, unknown>;
  return {
    id: c.id as string,
    name: c.name as string,
    description: (c.description as string) ?? "",
    domain: typeof c.domain === "string" ? c.domain : undefined,
    secondsPerReview: typeof c.secondsPerReview === "number" ? c.secondsPerReview : undefined,
    secondsPerNew: typeof c.secondsPerNew === "number" ? c.secondsPerNew : undefined,
    defaultUnlockAccuracy:
      typeof c.defaultUnlockAccuracy === "number" ? c.defaultUnlockAccuracy : undefined,
    defaultUnlockCoverage:
      typeof c.defaultUnlockCoverage === "number" ? c.defaultUnlockCoverage : undefined,
    stages: (c.stages as StageDefinition[]).map((s) => ({
      id: s.id,
      name: s.name,
      cardCount: s.cardCount,
      requires: s.requires ? [...s.requires] : undefined,
      difficulty: s.difficulty,
      description: s.description,
    })),
  };
}
