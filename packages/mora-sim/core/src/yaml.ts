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
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_DEPTH = 64;
const MAX_TOTAL_CARDS = 100_000;

function setSafeProperty(
  target: Record<string, unknown>,
  key: string,
  value: unknown,
  lineNo?: number,
): void {
  if (FORBIDDEN_KEYS.has(key)) {
    throw new Error(
      `Forbidden key '${key}'${lineNo !== undefined ? ` at line ${lineNo}` : ""}.`,
    );
  }
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

function assertSafeObjectGraph(root: unknown): void {
  const stack: Array<{ node: unknown; depth: number }> = [{ node: root, depth: 0 }];
  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (depth > MAX_DEPTH) {
      throw new Error(`Curriculum nesting exceeds maximum depth of ${MAX_DEPTH}.`);
    }
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (item && typeof item === "object") {
          stack.push({ node: item, depth: depth + 1 });
        }
      }
      continue;
    }
    for (const key of Object.keys(node as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key)) {
        throw new Error(`Forbidden key '${key}' in curriculum input.`);
      }
      const val = (node as Record<string, unknown>)[key];
      if (val && typeof val === "object") {
        stack.push({ node: val, depth: depth + 1 });
      }
    }
  }
}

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
    const leadingWs = withoutComment.match(/^[ \t]*/)?.[0] ?? "";
    if (leadingWs.includes("\t")) {
      throw new Error(`Tab indentation is not allowed at line ${i + 1}; use spaces.`);
    }
    const indent = leadingWs.length;
    const content = withoutComment.slice(indent);
    if (content === "---" || content === "...") continue;
    tokens.push({ indent, content, lineNo: i + 1 });
  }
  return tokens;
}

function parseScalar(raw: string, lineNo?: number): unknown {
  const loc = lineNo !== undefined ? ` at line ${lineNo}` : "";
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "null" || trimmed === "~") return null;
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;

  if (trimmed.startsWith('"')) {
    if (!trimmed.endsWith('"') || trimmed.length < 2) {
      throw new Error(`Unterminated double-quoted string${loc}.`);
    }
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new Error(`Malformed double-quoted string escape${loc}: ${trimmed}`);
    }
  }
  if (trimmed.startsWith("'")) {
    if (!trimmed.endsWith("'") || trimmed.length < 2) {
      throw new Error(`Unterminated single-quoted string${loc}.`);
    }
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed.startsWith("[")) {
    if (!trimmed.endsWith("]")) {
      throw new Error(`Unclosed flow sequence${loc}.`);
    }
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
        items.push(parseScalar(current, lineNo));
        current = "";
        continue;
      }
      current += ch;
    }
    if (inSingle || inDouble) {
      throw new Error(`Unterminated quoted string inside flow sequence${loc}.`);
    }
    if (current.trim().length > 0) {
      items.push(parseScalar(current, lineNo));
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
    return this.parseNode(this.lines[0].indent, 0);
  }

  private peek(): TokenLine | undefined {
    return this.lines[this.index];
  }

  private parseNode(minIndent: number, depth: number): unknown {
    if (depth > MAX_DEPTH) {
      const lineNo = this.peek()?.lineNo;
      throw new Error(
        `YAML nesting exceeds maximum depth of ${MAX_DEPTH}${lineNo !== undefined ? ` at line ${lineNo}` : ""}.`,
      );
    }
    const line = this.peek();
    if (!line || line.indent < minIndent) return null;
    if (line.content === "-" || line.content.startsWith("- ")) {
      return this.parseSequence(line.indent, depth);
    }
    return this.parseMapping(line.indent, depth);
  }

  private parseSequence(seqIndent: number, depth: number): unknown[] {
    if (depth > MAX_DEPTH) {
      throw new Error(`YAML nesting exceeds maximum depth of ${MAX_DEPTH}.`);
    }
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
          result.push(this.parseNode(next.indent, depth + 1));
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
            setSafeProperty(obj, kv.key, this.parseNode(next.indent, depth + 1), line.lineNo);
          } else {
            setSafeProperty(obj, kv.key, null, line.lineNo);
          }
        } else {
          setSafeProperty(obj, kv.key, parseScalar(kv.rest, line.lineNo), line.lineNo);
        }
        // Parse sibling keys indented deeper than the `-`
        const next = this.peek();
        if (next && next.indent > seqIndent) {
          const rest = this.parseMapping(next.indent, depth + 1);
          for (const key of Object.keys(rest)) {
            setSafeProperty(obj, key, rest[key], next.lineNo);
          }
        }
        result.push(obj);
      } else {
        result.push(parseScalar(afterDash, line.lineNo));
      }
    }
    return result;
  }

  private parseMapping(mapIndent: number, depth: number): Record<string, unknown> {
    if (depth > MAX_DEPTH) {
      throw new Error(`YAML nesting exceeds maximum depth of ${MAX_DEPTH}.`);
    }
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
          setSafeProperty(result, kv.key, this.parseNode(next.indent, depth + 1), line.lineNo);
        } else if (next && next.indent === mapIndent && (next.content === "-" || next.content.startsWith("- "))) {
          setSafeProperty(result, kv.key, this.parseSequence(next.indent, depth + 1), line.lineNo);
        } else {
          setSafeProperty(result, kv.key, null, line.lineNo);
        }
      } else {
        setSafeProperty(result, kv.key, parseScalar(kv.rest, line.lineNo), line.lineNo);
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
    const parsed = JSON.parse(trimmed) as unknown;
    assertSafeObjectGraph(parsed);
    return parsed;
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
  if (raw.domain !== undefined && typeof raw.domain !== "string") {
    errors.push({ path: "domain", message: "Curriculum 'domain' must be a string." });
  }
  if (
    raw.secondsPerReview !== undefined &&
    (typeof raw.secondsPerReview !== "number" ||
      !Number.isFinite(raw.secondsPerReview) ||
      raw.secondsPerReview <= 0)
  ) {
    errors.push({
      path: "secondsPerReview",
      message: "'secondsPerReview' must be a positive finite number.",
    });
  }
  if (
    raw.secondsPerNew !== undefined &&
    (typeof raw.secondsPerNew !== "number" ||
      !Number.isFinite(raw.secondsPerNew) ||
      raw.secondsPerNew <= 0)
  ) {
    errors.push({
      path: "secondsPerNew",
      message: "'secondsPerNew' must be a positive finite number.",
    });
  }
  if (
    raw.defaultUnlockAccuracy !== undefined &&
    (typeof raw.defaultUnlockAccuracy !== "number" ||
      !Number.isFinite(raw.defaultUnlockAccuracy) ||
      raw.defaultUnlockAccuracy <= 0 ||
      raw.defaultUnlockAccuracy > 1)
  ) {
    errors.push({
      path: "defaultUnlockAccuracy",
      message: "'defaultUnlockAccuracy' must be a finite number in (0, 1].",
    });
  }
  if (
    raw.defaultUnlockCoverage !== undefined &&
    (typeof raw.defaultUnlockCoverage !== "number" ||
      !Number.isFinite(raw.defaultUnlockCoverage) ||
      raw.defaultUnlockCoverage <= 0 ||
      raw.defaultUnlockCoverage > 1)
  ) {
    errors.push({
      path: "defaultUnlockCoverage",
      message: "'defaultUnlockCoverage' must be a finite number in (0, 1].",
    });
  }

  if (!Array.isArray(raw.stages) || raw.stages.length === 0) {
    errors.push({ path: "stages", message: "'stages' must be a non-empty array." });
    return { valid: false, errors };
  }

  const stageIds = new Set<string>();
  const adj = new Map<string, string[]>();
  let totalCards = 0;

  raw.stages.forEach((entry, idx) => {
    const basePath = `stages[${idx}]`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push({ path: basePath, message: "Stage must be an object." });
      return;
    }
    const stage = entry as Record<string, unknown>;
    const id = stage.id;
    const hasValidId = typeof id === "string" && id.trim().length > 0;
    if (!hasValidId) {
      errors.push({ path: `${basePath}.id`, message: "Stage 'id' must be a non-empty string." });
    } else if (stageIds.has(id)) {
      errors.push({ path: `${basePath}.id`, message: `Duplicate stage id '${id}'.` });
    } else {
      stageIds.add(id);
    }

    if (typeof stage.name !== "string" || !stage.name.trim()) {
      errors.push({ path: `${basePath}.name`, message: "Stage 'name' must be a non-empty string." });
    }

    if (stage.description !== undefined && typeof stage.description !== "string") {
      errors.push({
        path: `${basePath}.description`,
        message: "Stage 'description' must be a string.",
      });
    }

    if (
      typeof stage.cardCount !== "number" ||
      !Number.isFinite(stage.cardCount) ||
      !Number.isInteger(stage.cardCount) ||
      stage.cardCount <= 0
    ) {
      errors.push({
        path: `${basePath}.cardCount`,
        message: "Stage 'cardCount' must be a positive integer.",
      });
    } else {
      totalCards += stage.cardCount;
    }

    if (
      stage.difficulty !== undefined &&
      (typeof stage.difficulty !== "number" ||
        !Number.isFinite(stage.difficulty) ||
        stage.difficulty < 0.3 ||
        stage.difficulty > 3.0)
    ) {
      errors.push({
        path: `${basePath}.difficulty`,
        message: "Stage 'difficulty' must be a finite number between 0.3 and 3.0.",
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
        if (hasValidId) {
          adj.set(id, adj.has(id) ? [...adj.get(id)!, ...reqs] : reqs);
        }
      }
    } else if (hasValidId && !adj.has(id)) {
      adj.set(id, []);
    }
  });

  if (totalCards > MAX_TOTAL_CARDS) {
    errors.push({
      path: "stages",
      message: `Total card count (${totalCards}) exceeds maximum allowed (${MAX_TOTAL_CARDS}).`,
    });
  }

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

  // Iterative 3-color DFS cycle detection (0=unvisited, 1=visiting, 2=visited)
  // Skips self-cycles since they are explicitly reported above.
  const color = new Map<string, 0 | 1 | 2>();
  const pathStack: string[] = [];
  const reportedCycles = new Set<string>();

  for (const start of stageIds) {
    if ((color.get(start) ?? 0) !== 0) continue;
    const frames: Array<{ node: string; nextIdx: number }> = [{ node: start, nextIdx: 0 }];
    color.set(start, 1);
    pathStack.push(start);

    while (frames.length > 0) {
      const frame = frames[frames.length - 1];
      const neighbors = adj.get(frame.node) ?? [];
      if (frame.nextIdx >= neighbors.length) {
        frames.pop();
        pathStack.pop();
        color.set(frame.node, 2);
        continue;
      }
      const next = neighbors[frame.nextIdx++];
      if (next === frame.node || !stageIds.has(next)) continue;
      const state = color.get(next) ?? 0;
      if (state === 1) {
        const cycleStart = pathStack.indexOf(next);
        const cycle = [...pathStack.slice(cycleStart), next].join(" -> ");
        if (!reportedCycles.has(cycle)) {
          reportedCycles.add(cycle);
          errors.push({
            path: "stages",
            message: `Prerequisite DAG cycle detected: ${cycle}`,
          });
        }
      } else if (state === 0) {
        color.set(next, 1);
        pathStack.push(next);
        frames.push({ node: next, nextIdx: 0 });
      }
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
