// SPDX-License-Identifier: MIT
import { badgeKanaSvg, badgeSimSvg, badgeSpeechSvg } from "./icons.js";

interface DiffOp {
  op: "match" | "substitute" | "missing" | "extra";
  kind:
    | "match"
    | "voicing"
    | "handakuten"
    | "vowel_length"
    | "sokuon_dropped"
    | "sokuon_added"
    | "missing"
    | "extra"
    | "substitution";
  display: string;
  badge: string;
  aria: string;
}

const VOICING_PAIRS: Record<string, string> = {
  か: "が", が: "か", き: "ぎ", ぎ: "き", く: "ぐ", ぐ: "く", け: "げ", げ: "け", こ: "ご", ご: "こ",
  さ: "ざ", ざ: "さ", し: "じ", じ: "し", す: "ず", ず: "す", せ: "ぜ", ぜ: "せ", そ: "ぞ", ぞ: "そ",
  た: "だ", だ: "た", ち: "ぢ", ぢ: "ち", つ: "づ", づ: "つ", て: "で", で: "て", と: "ど", ど: "と",
  は: "ば", ば: "は", ひ: "び", び: "ひ", ふ: "ぶ", ぶ: "ふ", へ: "べ", べ: "へ", ほ: "ぼ", ぼ: "ほ",
};

const HANDAKUTEN_PAIRS: Record<string, string> = {
  は: "ぱ", ぱ: "は", ひ: "ぴ", ぴ: "ひ", ふ: "ぷ", ぷ: "ふ", へ: "ぺ", ぺ: "へ", ほ: "ぽ", ぽ: "ほ",
  ば: "ぱ",
};

const SMALL_KANA = new Set(["ゃ", "ゅ", "ょ", "ぁ", "ぃ", "ぅ", "ぇ", "ぉ", "ャ", "ュ", "ョ", "ァ", "ィ", "ゥ", "ェ", "ォ"]);

function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function splitMorae(text: string): string[] {
  const chars = Array.from(text.trim());
  const out: string[] = [];
  for (const ch of chars) {
    if (SMALL_KANA.has(ch) && out.length > 0) {
      out[out.length - 1] += ch;
    } else {
      out.push(ch);
    }
  }
  return out;
}

function classifyPair(exp: string, act: string): { kind: DiffOp["kind"]; badge: string; cost: number } {
  if (exp === act) return { kind: "match", badge: "ok", cost: 0 };
  if (VOICING_PAIRS[exp] === act) return { kind: "voicing", badge: "゛ voicing", cost: 0.55 };
  if (HANDAKUTEN_PAIRS[exp] === act || (exp === "ぱ" && act === "ば")) {
    return { kind: "handakuten", badge: "゜ pair", cost: 0.55 };
  }
  if ((exp === "う" && act === "お") || (exp === "お" && act === "う") || exp === "ー" || act === "ー") {
    return { kind: "vowel_length", badge: "ー length", cost: 0.6 };
  }
  return { kind: "substitution", badge: "diff", cost: 1.0 };
}

/**
 * Lightweight Needleman-Wunsch mora diff preview mirroring BRAND_GUIDE.md §5.2.
 */
function computeMiniDiff(expected: string, actual: string): { ops: DiffOp[]; mer: number } {
  const e = splitMorae(expected);
  const a = splitMorae(actual);
  const n = e.length;
  const m = a.length;

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) dp[i][0] = i;
  for (let j = 1; j <= m; j++) dp[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const subCost = classifyPair(e[i - 1], a[j - 1]).cost;
      dp[i][j] = Math.min(dp[i - 1][j - 1] + subCost, dp[i - 1][j] + 1, dp[i][j - 1] + 1);
    }
  }

  const ops: DiffOp[] = [];
  let i = n;
  let j = m;
  let errors = 0;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const cls = classifyPair(e[i - 1], a[j - 1]);
      if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + cls.cost)) < 1e-9) {
        if (cls.kind === "match") {
          ops.push({
            op: "match",
            kind: "match",
            display: e[i - 1],
            badge: "match",
            aria: `${e[i - 1]} matched`,
          });
        } else {
          errors += 1;
          ops.push({
            op: "substitute",
            kind: cls.kind,
            display: `${a[j - 1]}→${e[i - 1]}`,
            badge: cls.badge,
            aria: `${cls.kind}: typed ${a[j - 1]}, expected ${e[i - 1]}`,
          });
        }
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && Math.abs(dp[i][j] - (dp[i - 1][j] + 1)) < 1e-9) {
      errors += 1;
      const ch = e[i - 1];
      if (ch === "っ" || ch === "ッ") {
        ops.push({
          op: "missing",
          kind: "sokuon_dropped",
          display: ch,
          badge: "っ drop",
          aria: `sokuon dropped: missing ${ch}`,
        });
      } else if (ch === "う" || ch === "ー" || (i > 1 && ch === "お")) {
        ops.push({
          op: "missing",
          kind: "vowel_length",
          display: `[${ch}]`,
          badge: "ー short",
          aria: `vowel length shortened: missing ${ch}`,
        });
      } else {
        ops.push({
          op: "missing",
          kind: "missing",
          display: `[${ch}]`,
          badge: "missing",
          aria: `missing mora ${ch}`,
        });
      }
      i--;
    } else {
      errors += 1;
      const ch = a[j - 1];
      if (ch === "っ" || ch === "ッ") {
        ops.push({
          op: "extra",
          kind: "sokuon_added",
          display: ch,
          badge: "っ extra",
          aria: `extra sokuon ${ch}`,
        });
      } else if (ch === "う" || ch === "ー") {
        ops.push({
          op: "extra",
          kind: "vowel_length",
          display: ch,
          badge: "ー long",
          aria: `vowel length added: extra ${ch}`,
        });
      } else {
        ops.push({
          op: "extra",
          kind: "extra",
          display: ch,
          badge: "extra",
          aria: `extra mora ${ch}`,
        });
      }
      j--;
    }
  }

  ops.reverse();
  const mer = n > 0 ? errors / n : m > 0 ? 1 : 0;
  return { ops, mer };
}

interface PitchExample {
  pattern: string;
  nucleus: number;
  word: string;
  reading: string;
  particle: string;
  gloss: string;
  morae: string[];
  /** H = 1, L = 0 for each word mora + trailing particle */
  steps: Array<0 | 1>;
}

const PITCH_EXAMPLES: PitchExample[] = [
  {
    pattern: "heiban · 平板 (0)",
    nucleus: 0,
    word: "さくら (桜)",
    reading: "さくら",
    particle: "が",
    gloss: "No downstep; stays high onto particle が.",
    morae: ["さ", "く", "ら"],
    steps: [0, 1, 1, 1],
  },
  {
    pattern: "atamadaka · 頭高 (1)",
    nucleus: 1,
    word: "はし (箸)",
    reading: "はし",
    particle: "が",
    gloss: "High mora 1, Shu downstep after は.",
    morae: ["は", "し"],
    steps: [1, 0, 0],
  },
  {
    pattern: "nakadaka · 中高 (2)",
    nucleus: 2,
    word: "たまご (卵)",
    reading: "たまご",
    particle: "が",
    gloss: "Peaks on ま, drops cleanly before ご.",
    morae: ["た", "ま", "ご"],
    steps: [0, 1, 0, 0],
  },
  {
    pattern: "odaka · 尾高 (2)",
    nucleus: 2,
    word: "はし (橋)",
    reading: "はし",
    particle: "が",
    gloss: "Drops onto hollow trailing particle が.",
    morae: ["は", "し"],
    steps: [0, 1, 0],
  },
];

/**
 * Accessible inline pitch-accent SVG strictly matching BRAND_GUIDE.md §5.1.
 */
function renderPitchSvg(ex: PitchExample): string {
  const moraWidth = 38;
  const padX = 20;
  const yHigh = 22;
  const yLow = 48;
  const totalNodes = ex.morae.length + 1;
  const width = padX * 2 + (totalNodes - 1) * moraWidth;
  const height = 84;
  const xs = Array.from({ length: totalNodes }, (_, i) => padX + i * moraWidth);
  const ys = ex.steps.map((s) => (s === 1 ? yHigh : yLow));

  const segments: string[] = [];
  for (let i = 0; i < totalNodes - 1; i++) {
    const isDrop = ex.steps[i] === 1 && ex.steps[i + 1] === 0;
    const stroke = isDrop ? "var(--mora-shu)" : "var(--mora-ai)";
    segments.push(
      `<line x1="${xs[i]}" y1="${ys[i]}" x2="${xs[i + 1]}" y2="${ys[i + 1]}" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>`,
    );
    if (isDrop) {
      // Crisp downstep hook (┐) cue at nucleus
      const hx = xs[i] + 10;
      const hy = ys[i] - 8;
      segments.push(
        `<polyline points="${hx - 5},${hy} ${hx},${hy} ${hx},${hy + 6}" fill="none" stroke="var(--mora-shu)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
      );
    }
  }

  const nodes = ex.steps
    .map((_, i) => {
      const isParticle = i === totalNodes - 1;
      const label = isParticle ? ex.particle : ex.morae[i];
      const circle = isParticle
        ? `<circle cx="${xs[i]}" cy="${ys[i]}" r="5" fill="var(--mora-surface)" stroke="var(--mora-slate)" stroke-width="2" stroke-dasharray="2.5 2"/>`
        : `<circle cx="${xs[i]}" cy="${ys[i]}" r="5" fill="var(--mora-ai)"/>`;
      return `${circle}<text x="${xs[i]}" y="74" text-anchor="middle" font-family="Noto Sans JP, sans-serif" font-size="16" fill="${isParticle ? "var(--mora-ink-muted)" : "var(--mora-ink)"}">${label}</text>`;
    })
    .join("");

  const titleId = `pitch-title-${ex.reading}-${ex.nucleus}`;
  const descId = `pitch-desc-${ex.reading}-${ex.nucleus}`;

  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="${titleId} ${descId}">
    <title id="${titleId}">${ex.word} — ${ex.pattern}</title>
    <desc id="${descId}">${ex.gloss}</desc>
    <line x1="${padX - 6}" y1="${yHigh}" x2="${width - padX + 6}" y2="${yHigh}" stroke="var(--mora-border)" stroke-width="1" stroke-dasharray="2 4"/>
    <line x1="${padX - 6}" y1="${yLow}" x2="${width - padX + 6}" y2="${yLow}" stroke="var(--mora-border)" stroke-width="1" stroke-dasharray="2 4"/>
    ${segments.join("")}
    ${nodes}
  </svg>`;
}

const DIFF_SAMPLES = [
  { label: "Voicing か↔が", expected: "かがみ", actual: "かかみ" },
  { label: "Vowel length お↔おう", expected: "とうきょう", actual: "ときょう" },
  { label: "Sokuon きた↔きった", expected: "きった", actual: "きた" },
  { label: "Handakuten は↔ぱ", expected: "ぱん", actual: "はん" },
  { label: "Exact match", expected: "さくら", actual: "さくら" },
];

export function renderSuiteHub(container: HTMLElement, onCopy: (text: string) => void): void {
  const archDiagram = `<svg viewBox="0 0 380 210" width="100%" role="img" aria-label="Mora Suite architecture flow">
    <rect x="8" y="14" width="110" height="48" rx="9" fill="var(--mora-surface)" stroke="var(--mora-shu)" stroke-width="1.8"/>
    <text x="63" y="36" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11.5" font-weight="600" fill="var(--mora-ink)">mora-kana</text>
    <text x="63" y="51" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" fill="var(--mora-ink-muted)">Ruby + TS · 0 deps</text>

    <rect x="135" y="14" width="110" height="48" rx="9" fill="var(--mora-surface)" stroke="var(--mora-ai)" stroke-width="1.8"/>
    <text x="190" y="36" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11.5" font-weight="600" fill="var(--mora-ink)">mora-speech</text>
    <text x="190" y="51" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" fill="var(--mora-ink-muted)">FastAPI + SDKs</text>

    <rect x="262" y="14" width="110" height="48" rx="9" fill="var(--mora-surface)" stroke="var(--mora-matcha)" stroke-width="1.8"/>
    <text x="317" y="36" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11.5" font-weight="600" fill="var(--mora-ink)">mora-sim</text>
    <text x="317" y="51" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" fill="var(--mora-ink-muted)">FSRS-6 CLI + Web</text>

    <line x1="63" y1="62" x2="63" y2="92" stroke="var(--mora-border)" stroke-width="1.5"/>
    <line x1="190" y1="62" x2="190" y2="92" stroke="var(--mora-border)" stroke-width="1.5"/>
    <line x1="317" y1="62" x2="317" y2="92" stroke="var(--mora-border)" stroke-width="1.5"/>

    <rect x="8" y="92" width="364" height="42" rx="9" fill="var(--mora-surface-muted)" stroke="var(--mora-border)" stroke-width="1.2"/>
    <text x="190" y="110" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10.5" font-weight="600" fill="var(--mora-ink)">spec/ · Language-Agnostic Contracts</text>
    <text x="190" y="125" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="var(--mora-ink-muted)">kana_cases.yaml  ·  speech-v1.openapi.yaml  ·  fsrs6_vectors.json</text>

    <line x1="190" y1="134" x2="190" y2="156" stroke="var(--mora-border)" stroke-width="1.5"/>
    <rect x="52" y="156" width="276" height="40" rx="9" fill="var(--mora-surface)" stroke="var(--mora-border)" stroke-width="1.2" stroke-dasharray="4 3"/>
    <text x="190" y="175" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="600" fill="var(--mora-ink)">rehearse / rehearse-rails · Custom Apps</text>
    <text x="190" y="188" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" fill="var(--mora-ink-muted)">Clean-room MIT · Zero bundled proprietary corpora</text>
  </svg>`;

  container.innerHTML = `<div class="hub">
    <section class="panel hub-hero">
      <div>
        <div class="hub-eyebrow">拍 · モーラ · Open-Source Japanese Language Suite</div>
        <h1>Writing, pitch, and <em>memory cadence</em> — contract-first.</h1>
        <p>
          <strong>Mora</strong> is a modular MIT-licensed suite for developers building Japanese learning apps
          and spaced-repetition curricula. Every package ships independently, shares deterministic contract
          vectors under <code>spec/</code>, and strictly excludes licensed corpora and proprietary voice weights.
        </p>
      </div>
      <div class="hub-arch-box">${archDiagram}</div>
    </section>

    <section class="hub-grid">
      <article class="panel pkg-card">
        <div class="pkg-head">
          ${badgeKanaSvg()}
          <div>
            <div class="pkg-name">mora-kana</div>
            <div class="pkg-tag">Ruby gem &amp; @mora-jp/kana</div>
          </div>
        </div>
        <p class="pkg-desc">Zero-dependency mora segmentation, Hepburn romaji, weighted Needleman–Wunsch learner diffing, and visual/phonetic confusable distractors.</p>
        <ul class="pkg-bullets">
          <li>Preserves <span class="jp">っ</span>, <span class="jp">ん</span>, <span class="jp">ー</span>, and loanword combos</li>
          <li>Accessible non-color-only diff HTML output</li>
          <li>200+ parity vectors via <code>spec/kana_cases.yaml</code></li>
        </ul>
        <div class="code-snippet">
          <code>npm install @mora-jp/kana</code>
          <button type="button" class="btn btn-sm" data-copy="npm install @mora-jp/kana">Copy</button>
        </div>
      </article>

      <article class="panel pkg-card">
        <div class="pkg-head">
          ${badgeSpeechSvg()}
          <div>
            <div class="pkg-name">mora-speech</div>
            <div class="pkg-tag">FastAPI sidecar + Ruby/TS SDKs</div>
          </div>
        </div>
        <p class="pkg-desc">Containerized tokenization, furigana spans, BYO pitch-accent contour SVG renderer, and SHA-256 cached TTS synthesis behind one OpenAPI 3.1 contract.</p>
        <ul class="pkg-bullets">
          <li>Sudachi / GiNZA / deterministic CI mock modes</li>
          <li>Bring-your-own TSV/CSV accent dictionary</li>
          <li>Zero-dep <code>Net::HTTP</code> &amp; native <code>fetch</code> clients</li>
        </ul>
        <div class="code-snippet">
          <code>npm install @mora-jp/speech</code>
          <button type="button" class="btn btn-sm" data-copy="npm install @mora-jp/speech">Copy</button>
        </div>
      </article>

      <article class="panel pkg-card">
        <div class="pkg-head">
          ${badgeSimSvg()}
          <div>
            <div class="pkg-name">mora-sim</div>
            <div class="pkg-tag">@mora-jp/sim CLI &amp; Web Playground</div>
          </div>
        </div>
        <p class="pkg-desc">Exact 21-parameter FSRS-6, SM-2, and Leitner curriculum workload simulator with DAG unlock gating, burnout detection, and custom weight import.</p>
        <ul class="pkg-bullets">
          <li>31 FSRS-6 parity vectors in <code>spec/fsrs6_vectors.json</code></li>
          <li>4 built-in presets + YAML/JSON cycle validation</li>
          <li>Terminal table, CSV, JSON, and standalone SVG export</li>
        </ul>
        <div class="code-snippet">
          <code>npx @mora-jp/sim run kana-spiral --compare sm2,leitner</code>
          <button type="button" class="btn btn-sm" data-copy="npx @mora-jp/sim run kana-spiral --compare sm2,leitner">Copy</button>
        </div>
      </article>
    </section>

    <section class="panel hub-section">
      <div class="hub-section-head">
        <div>
          <h2>Interactive <span class="mono" style="font-size:22px">mora-kana</span> Diff Preview</h2>
          <p>Mistake categories pair subtle semantic tints with non-color-only underlines, badges, and ARIA labels.</p>
        </div>
      </div>
      <div class="diff-presets">
        ${DIFF_SAMPLES.map(
          (s, idx) =>
            `<button type="button" class="btn btn-sm" data-diff-preset="${idx}">${s.label}</button>`,
        ).join("")}
      </div>
      <div class="diff-inputs">
        <div class="diff-input-wrap">
          <label for="diff-expected">Expected (target kana)</label>
          <input id="diff-expected" type="text" value="とうきょう" />
        </div>
        <div class="diff-input-wrap">
          <label for="diff-actual">Learner input (actual kana)</label>
          <input id="diff-actual" type="text" value="ときょう" />
        </div>
      </div>
      <div class="diff-output-box" id="diff-output"></div>
    </section>

    <section class="panel hub-section">
      <div class="hub-section-head">
        <div>
          <h2><span class="mono" style="font-size:22px">mora-speech</span> Pitch-Accent SVG Gallery</h2>
          <p>Standardized 38px mora steps, high/low reference rails, Shu Vermilion downstep hooks (<span class="jp">┐</span>), and hollow dashed trailing particles.</p>
        </div>
      </div>
      <div class="pitch-grid">
        ${PITCH_EXAMPLES.map(
          (ex) => `<figure class="pitch-card" style="margin:0">
            <span class="pitch-class-pill">${ex.pattern}</span>
            ${renderPitchSvg(ex)}
            <figcaption style="text-align:center">
              <div class="pitch-word">${ex.word}</div>
              <div class="pitch-gloss">${ex.gloss}</div>
            </figcaption>
          </figure>`,
        ).join("")}
      </div>
    </section>
  </div>`;

  // Wire copy buttons
  container.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const txt = btn.dataset.copy ?? "";
      onCopy(txt);
    });
  });

  // Wire interactive diff preview
  const expInput = container.querySelector("#diff-expected") as HTMLInputElement;
  const actInput = container.querySelector("#diff-actual") as HTMLInputElement;
  const output = container.querySelector("#diff-output") as HTMLElement;

  const updateDiff = (): void => {
    const { ops, mer } = computeMiniDiff(expInput.value, actInput.value);
    const opHtml = ops
      .map((o) => {
        const kind = escapeHtml(o.kind);
        const aria = escapeHtml(o.aria);
        const display = escapeHtml(o.display);
        const badge = escapeHtml(o.badge);
        return (
          `<span class="mora-diff-op" data-kind="${kind}" aria-label="${aria}" title="${aria}">` +
          `<span class="diff-char">${display}</span>` +
          `<span class="diff-badge">${badge}</span>` +
          `</span>`
        );
      })
      .join("");
    const status = mer === 0 ? "Exact match" : `Mora Error Rate: ${(mer * 100).toFixed(0)}%`;
    output.innerHTML = `<div class="diff-ops">${opHtml || '<span class="drawer-note">Type kana above to inspect unit alignment.</span>'}</div>
      <div class="diff-summary">
        <div style="font-weight:600;color:${mer === 0 ? "var(--mora-matcha)" : "var(--mora-shu)"}">${status}</div>
        <div>${ops.length} aligned unit${ops.length === 1 ? "" : "s"}</div>
      </div>`;
  };

  container.querySelectorAll<HTMLButtonElement>("[data-diff-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sample = DIFF_SAMPLES[Number(btn.dataset.diffPreset)];
      if (!sample) return;
      expInput.value = sample.expected;
      actInput.value = sample.actual;
      updateDiff();
    });
  });

  expInput.addEventListener("input", updateDiff);
  actInput.addEventListener("input", updateDiff);
  updateDiff();
}
