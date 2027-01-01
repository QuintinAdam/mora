// SPDX-License-Identifier: MIT
import {
  DEFAULT_FSRS6_WEIGHTS,
  compareAlgorithms,
  formatCsv,
  formatJson,
  formatSvg,
  getPreset,
  listPresets,
  loadCurriculumFromString,
  totalCardsInCurriculum,
  type AlgorithmName,
  type ComparisonResult,
  type Curriculum,
} from "@mora-jp/sim";
import { renderLoadChart, renderRetentionChart } from "./charts.js";
import { masterEmblemSvg } from "./icons.js";
import {
  DEFAULT_STATE,
  parseCustomWeights,
  readStateFromHash,
  writeStateToHash,
  type PlaygroundState,
} from "./state.js";
import "./styles.css";
import { renderSuiteHub } from "./suite-hub.js";

const SAMPLE_YAML = `# Custom DAG Curriculum Example
id: custom-jp-plan
name: Custom Japanese Study Plan
description: Sample 3-stage prerequisite graph
seconds_per_new: 20
seconds_per_review: 7
stages:
  - id: foundations
    name: Foundations
    card_count: 80
    difficulty: 0.85
  - id: grammar
    name: Core Grammar
    card_count: 120
    requires: [foundations]
    difficulty: 1.05
  - id: reading
    name: Reading Practice
    card_count: 100
    requires: [grammar]
    difficulty: 1.2`;

const THEME_STORAGE_KEY = "mora-sim-theme";

function loadInitialTheme(): "light" | "dark" {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // ignore storage errors
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const app = document.getElementById("app") as HTMLElement;
let state: PlaygroundState = readStateFromHash();
let customCurriculum: Curriculum | null = null;
let lastComparison: ComparisonResult | null = null;
let currentTheme: "light" | "dark" = loadInitialTheme();
document.documentElement.dataset.theme = currentTheme;

const presets = listPresets();

app.innerHTML = `
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="#view=sim" id="brand-link">
        ${masterEmblemSvg()}
        <div class="brand-text">
          <span class="brand-title">Mora</span>
          <span class="brand-sub">拍 · Spaced-Repetition Suite</span>
        </div>
      </a>
      <div class="topbar-actions">
        <nav class="view-tabs" aria-label="Primary views">
          <button type="button" class="view-tab" id="tab-sim">Workload Simulator</button>
          <button type="button" class="view-tab" id="tab-hub">Mora Suite Hub</button>
        </nav>
        <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Toggle Washi Light and Sumi Dark theme">
          <span id="theme-label"></span>
        </button>
      </div>
    </div>
  </header>

  <main class="container">
    <section id="view-sim" class="sim-layout">
      <aside class="panel sidebar" aria-label="Simulation controls">
        <div class="sidebar-heading">
          <h2>Parameters</h2>
          <span class="seed-badge" id="seed-display">seed ${state.seed}</span>
        </div>

        <div class="control-group">
          <label class="control-label" for="ctrl-preset">Curriculum Preset</label>
          <select id="ctrl-preset" class="preset-select">
            ${presets
              .map(
                (p) =>
                  `<option value="${p.id}">${p.name} (${totalCardsInCurriculum(p).toLocaleString()} cards)</option>`,
              )
              .join("")}
            <option value="__custom__" disabled id="opt-custom">Custom YAML Curriculum</option>
          </select>
          <div class="preset-meta" id="preset-meta"></div>
        </div>

        <div class="control-group">
          <label class="control-label" for="ctrl-days">
            <span>Horizon</span>
            <span class="control-val" id="val-days"></span>
          </label>
          <input id="ctrl-days" type="range" min="30" max="365" step="5" />
          <div class="slider-ticks"><span>30d</span><span>180d</span><span>365d</span></div>
        </div>

        <div class="control-group">
          <label class="control-label" for="ctrl-new">
            <span>New cards / day</span>
            <span class="control-val" id="val-new"></span>
          </label>
          <input id="ctrl-new" type="range" min="1" max="60" step="1" />
          <div class="slider-ticks"><span>1</span><span>30</span><span>60</span></div>
        </div>

        <div class="control-group">
          <label class="control-label" for="ctrl-retention">
            <span>Target retention (FSRS-6)</span>
            <span class="control-val accent-matcha" id="val-retention"></span>
          </label>
          <input id="ctrl-retention" type="range" min="0.75" max="0.97" step="0.01" />
          <div class="slider-ticks"><span>75%</span><span>90%</span><span>97%</span></div>
        </div>

        <div class="control-group">
          <label class="control-label" for="ctrl-accuracy">
            <span>Learner accuracy modifier</span>
            <span class="control-val" id="val-accuracy"></span>
          </label>
          <input id="ctrl-accuracy" type="range" min="0.75" max="1.15" step="0.01" />
          <div class="slider-ticks"><span>0.75×</span><span>1.00×</span><span>1.15×</span></div>
        </div>

        <div class="control-group">
          <label class="control-label" for="ctrl-cap">
            <span>Daily review cap</span>
            <span class="control-val" id="val-cap"></span>
          </label>
          <input id="ctrl-cap" type="range" min="30" max="400" step="10" />
          <div class="slider-ticks"><span>30</span><span>200</span><span>400</span></div>
        </div>

        <div class="control-group">
          <label class="control-label" for="ctrl-burnout">
            <span>Burnout threshold</span>
            <span class="control-val accent-shu" id="val-burnout"></span>
          </label>
          <input id="ctrl-burnout" type="range" min="30" max="300" step="5" />
          <div class="slider-ticks"><span>30</span><span>120</span><span>300</span></div>
        </div>

        <div class="control-group">
          <label class="control-label" for="ctrl-gate">
            <span>Unlock gate accuracy</span>
            <span class="control-val" id="val-gate"></span>
          </label>
          <input id="ctrl-gate" type="range" min="0.60" max="0.95" step="0.01" />
          <div class="slider-ticks"><span>60%</span><span>85%</span><span>95%</span></div>
        </div>

        <div class="control-group">
          <div class="control-label"><span>Schedulers</span></div>
          <div class="algo-toggles">
            <button type="button" class="algo-chip" data-algo="fsrs6">
              <span class="swatch"></span><span>FSRS-6</span>
            </button>
            <button type="button" class="algo-chip" data-algo="sm2">
              <span class="swatch"></span><span>SM-2</span>
            </button>
            <button type="button" class="algo-chip" data-algo="leitner">
              <span class="swatch"></span><span>Leitner</span>
            </button>
          </div>
        </div>

        <details class="drawer">
          <summary>Custom 21-param FSRS-6 Weights</summary>
          <div class="drawer-body">
            <div class="drawer-note">Paste weights exported from <code>rehearse</code> / <code>rehearse-rails</code> (comma-separated or JSON array).</div>
            <textarea id="ctrl-weights" class="drawer-textarea" spellcheck="false"></textarea>
            <div id="weights-error" class="drawer-error hidden"></div>
            <div class="drawer-actions">
              <button type="button" class="btn btn-sm" id="btn-reset-weights">Default weights</button>
            </div>
          </div>
        </details>

        <details class="drawer">
          <summary>Custom Curriculum YAML / JSON</summary>
          <div class="drawer-body">
            <div class="drawer-note">Define stages, <code>card_count</code>, and acyclic <code>requires</code> edges to simulate your own deck.</div>
            <textarea id="ctrl-yaml" class="drawer-textarea" style="min-height:132px" spellcheck="false"></textarea>
            <div id="yaml-error" class="drawer-error hidden"></div>
            <div class="drawer-actions">
              <button type="button" class="btn btn-sm btn-primary" id="btn-load-yaml">Load YAML</button>
              <button type="button" class="btn btn-sm" id="btn-clear-yaml">Use Preset</button>
            </div>
          </div>
        </details>
      </aside>

      <div class="sim-main">
        <div class="panel sim-header">
          <div class="sim-title-block">
            <h1 id="sim-title">Workload Simulator</h1>
            <p id="sim-subtitle"></p>
          </div>
          <div class="action-bar">
            <button type="button" class="btn btn-primary" id="btn-share">Share Link</button>
            <button type="button" class="btn" id="btn-csv">Export CSV</button>
            <button type="button" class="btn" id="btn-json">Export JSON</button>
            <button type="button" class="btn" id="btn-svg">Export SVG</button>
            <button type="button" class="btn" id="btn-reset">Reset</button>
          </div>
        </div>

        <section class="kpi-strip" id="kpi-strip" aria-label="Simulation KPIs"></section>

        <article class="panel chart-card">
          <div class="chart-head">
            <div>
              <h3>Daily Review Load</h3>
              <p>Scheduled reviews plus new cards introduced each day. Hover to inspect daily counts &amp; backlog.</p>
            </div>
            <div class="chart-legend">
              <span class="legend-item"><span class="legend-line"></span>FSRS-6</span>
              <span class="legend-item"><span class="legend-line sm2"></span>SM-2</span>
              <span class="legend-item"><span class="legend-line leitner"></span>Leitner</span>
              <span class="legend-item"><span class="legend-band"></span>Burnout</span>
            </div>
          </div>
          <div class="chart-stage" id="chart-load"></div>
        </article>

        <article class="panel chart-card">
          <div class="chart-head">
            <div>
              <h3>Retention &amp; Cumulative Mastery</h3>
              <p>Latent true retention trajectory (left axis) overlaid on cumulative mastered deck progress (right axis).</p>
            </div>
            <div class="chart-legend">
              <span class="legend-item"><span class="legend-line target"></span>Target R</span>
              <span class="legend-item"><span class="legend-area"></span>Mastered (primary)</span>
            </div>
          </div>
          <div class="chart-stage" id="chart-retention"></div>
        </article>

        <article class="panel timeline-card">
          <h3>Prerequisite DAG Stage Unlocks</h3>
          <div class="unlock-chips" id="unlock-chips"></div>
        </article>
      </div>
    </section>

    <section id="view-hub" class="hidden"></section>
  </main>

  <footer class="footer">
    <span>Mora Suite · Clean-room MIT open source · Zero backend, zero tracking</span>
    <span class="mono">FSRS-6 (21-param) · SM-2 · Leitner · deterministic mulberry32</span>
  </footer>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>
`;

// Elements
const tabSim = document.getElementById("tab-sim") as HTMLButtonElement;
const tabHub = document.getElementById("tab-hub") as HTMLButtonElement;
const viewSim = document.getElementById("view-sim") as HTMLElement;
const viewHub = document.getElementById("view-hub") as HTMLElement;
const themeToggle = document.getElementById("theme-toggle") as HTMLButtonElement;
const themeLabel = document.getElementById("theme-label") as HTMLSpanElement;
const brandLink = document.getElementById("brand-link") as HTMLAnchorElement;
const toast = document.getElementById("toast") as HTMLElement;

const ctrlPreset = document.getElementById("ctrl-preset") as HTMLSelectElement;
const optCustom = document.getElementById("opt-custom") as HTMLOptionElement;
const presetMeta = document.getElementById("preset-meta") as HTMLElement;
const ctrlDays = document.getElementById("ctrl-days") as HTMLInputElement;
const ctrlNew = document.getElementById("ctrl-new") as HTMLInputElement;
const ctrlRetention = document.getElementById("ctrl-retention") as HTMLInputElement;
const ctrlAccuracy = document.getElementById("ctrl-accuracy") as HTMLInputElement;
const ctrlCap = document.getElementById("ctrl-cap") as HTMLInputElement;
const ctrlBurnout = document.getElementById("ctrl-burnout") as HTMLInputElement;
const ctrlGate = document.getElementById("ctrl-gate") as HTMLInputElement;
const ctrlWeights = document.getElementById("ctrl-weights") as HTMLTextAreaElement;
const weightsError = document.getElementById("weights-error") as HTMLElement;
const ctrlYaml = document.getElementById("ctrl-yaml") as HTMLTextAreaElement;
const yamlError = document.getElementById("yaml-error") as HTMLElement;

const valDays = document.getElementById("val-days") as HTMLElement;
const valNew = document.getElementById("val-new") as HTMLElement;
const valRetention = document.getElementById("val-retention") as HTMLElement;
const valAccuracy = document.getElementById("val-accuracy") as HTMLElement;
const valCap = document.getElementById("val-cap") as HTMLElement;
const valBurnout = document.getElementById("val-burnout") as HTMLElement;
const valGate = document.getElementById("val-gate") as HTMLElement;
const seedDisplay = document.getElementById("seed-display") as HTMLElement;

const simTitle = document.getElementById("sim-title") as HTMLElement;
const simSubtitle = document.getElementById("sim-subtitle") as HTMLElement;
const kpiStrip = document.getElementById("kpi-strip") as HTMLElement;
const chartLoad = document.getElementById("chart-load") as HTMLElement;
const chartRetention = document.getElementById("chart-retention") as HTMLElement;
const unlockChips = document.getElementById("unlock-chips") as HTMLElement;

let toastTimer: number | undefined;
function showToast(msg: string): void {
  toast.textContent = msg;
  toast.classList.add("show");
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2200);
}

function copyText(text: string, label = "Copied to clipboard"): void {
  navigator.clipboard?.writeText(text).then(
    () => showToast(label),
    () => showToast("Copy unavailable — select text manually"),
  );
}

function syncThemeButton(): void {
  document.documentElement.dataset.theme = currentTheme;
  themeLabel.textContent = currentTheme === "light" ? "Sumi Dark" : "Washi Light";
}

function activeCurriculum(): Curriculum {
  if (customCurriculum) return customCurriculum;
  return getPreset(state.presetId) ?? presets[0];
}

function syncControlsFromState(): void {
  ctrlPreset.value = customCurriculum ? "__custom__" : activeCurriculum().id;
  ctrlDays.value = String(state.days);
  ctrlNew.value = String(state.newPerDay);
  ctrlRetention.value = String(state.targetRetention);
  ctrlAccuracy.value = String(state.accuracy);
  ctrlCap.value = String(state.reviewCap);
  ctrlBurnout.value = String(state.burnoutThreshold);
  ctrlGate.value = String(state.unlockAccuracy);
  ctrlWeights.value = state.customWeightsText;
  if (!ctrlYaml.value) ctrlYaml.value = SAMPLE_YAML;

  valDays.textContent = `${state.days} days`;
  valNew.textContent = `${state.newPerDay} / day`;
  valRetention.textContent = `${Math.round(state.targetRetention * 100)}%`;
  valAccuracy.textContent = `${state.accuracy.toFixed(2)}×`;
  valCap.textContent = `${state.reviewCap} / day`;
  valBurnout.textContent = `${state.burnoutThreshold} / day`;
  valGate.textContent = `${Math.round(state.unlockAccuracy * 100)}%`;
  seedDisplay.textContent = `seed ${state.seed}`;

  document.querySelectorAll<HTMLButtonElement>(".algo-chip").forEach((chip) => {
    const algo = chip.dataset.algo as AlgorithmName;
    chip.classList.toggle("active", state.algorithms.includes(algo));
  });

  const isSim = state.view === "sim";
  viewSim.classList.toggle("hidden", !isSim);
  viewHub.classList.toggle("hidden", isSim);
  tabSim.classList.toggle("active", isSim);
  tabHub.classList.toggle("active", !isSim);
}

function renderKpis(cmp: ComparisonResult): void {
  const primaryAlgo = cmp.algorithms[0];
  const primary = cmp.results[primaryAlgo];
  if (!primary) return;
  const k = primary.kpis;
  const altAlgo = cmp.algorithms.find((a) => a !== primaryAlgo);
  const alt = altAlgo ? cmp.results[altAlgo] : undefined;
  const altLabel = altAlgo === "sm2" ? "SM-2" : altAlgo === "leitner" ? "Leitner" : "FSRS-6";

  const cards = [
    {
      label: "Peak Daily Load",
      value: `${k.peakDailyReviews}`,
      cls: k.peakDailyReviews > cmp.options.burnoutThreshold ? "warn" : "",
      sub: alt ? `${altLabel}: ${alt.kpis.peakDailyReviews}` : `${primaryAlgo.toUpperCase()} max`,
    },
    {
      label: "Avg Daily Load",
      value: k.avgDailyReviews.toFixed(1),
      cls: "",
      sub: alt ? `${altLabel}: ${alt.kpis.avgDailyReviews.toFixed(1)}` : "reviews + new",
    },
    {
      label: "Final Retention",
      value: `${(k.finalRetention * 100).toFixed(1)}%`,
      cls: k.finalRetention >= cmp.options.targetRetention ? "good" : "warn",
      sub: `avg ${(k.avgRetention * 100).toFixed(1)}%`,
    },
    {
      label: "Mastered Cards",
      value: `${k.masteredCards}`,
      cls: "",
      sub: `of ${k.totalCards.toLocaleString()} (${Math.round((k.masteredCards / Math.max(k.totalCards, 1)) * 100)}%)`,
    },
    {
      label: "Burnout Days",
      value: `${k.burnoutDays}d`,
      cls: k.burnoutDays > 0 ? "warn" : "good",
      sub: alt ? `${altLabel}: ${alt.kpis.burnoutDays}d` : `>${cmp.options.burnoutThreshold}/day`,
    },
    {
      label: "Total Study Time",
      value: `${(k.totalMinutes / 60).toFixed(1)}h`,
      cls: "",
      sub: alt ? `${altLabel}: ${(alt.kpis.totalMinutes / 60).toFixed(1)}h` : `backlog max ${k.maxBacklog}`,
    },
  ];

  kpiStrip.innerHTML = cards
    .map(
      (c) => `<div class="kpi-card">
        <div class="kpi-label">${c.label}</div>
        <div class="kpi-value ${c.cls}">${c.value}</div>
        <div class="kpi-sub">${c.sub}</div>
      </div>`,
    )
    .join("");
}

function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function runAndRender(): void {
  const curriculum = activeCurriculum();
  const total = totalCardsInCurriculum(curriculum);
  presetMeta.textContent = `${curriculum.stages.length} stages · ${total.toLocaleString()} cards — ${curriculum.description}`;
  simTitle.textContent = curriculum.name;
  simSubtitle.textContent = `${curriculum.stages.length} stages · ${total.toLocaleString()} total cards · ${state.days}-day horizon at ${Math.round(state.targetRetention * 100)}% target retention`;

  const parsedW = parseCustomWeights(state.customWeightsText);
  if (parsedW.error) {
    weightsError.textContent = parsedW.error;
    weightsError.classList.remove("hidden");
  } else {
    weightsError.classList.add("hidden");
  }

  const cmp = compareAlgorithms(curriculum, state.algorithms, {
    days: state.days,
    newPerDay: state.newPerDay,
    targetRetention: state.targetRetention,
    accuracy: state.accuracy,
    reviewCap: state.reviewCap,
    burnoutThreshold: state.burnoutThreshold,
    unlockAccuracy: state.unlockAccuracy,
    seed: state.seed,
    weights: parsedW.weights ?? DEFAULT_FSRS6_WEIGHTS,
  });

  lastComparison = cmp;
  renderKpis(cmp);
  renderLoadChart(chartLoad, cmp);
  renderRetentionChart(chartRetention, cmp);

  const primary = cmp.results[cmp.algorithms[0]];
  if (primary) {
    const unlockedIds = new Set(primary.unlockEvents.map((e) => e.stageId));
    const chips = primary.unlockEvents.map(
      (e) =>
        `<span class="unlock-chip"><span class="unlock-day">D${e.day}</span><span>${escapeHtml(e.stageName)}</span></span>`,
    );
    const locked = curriculum.stages
      .filter((s) => !unlockedIds.has(s.id))
      .map(
        (s) =>
          `<span class="unlock-chip" style="opacity:0.55"><span class="unlock-day" style="color:var(--mora-ink-muted);background:var(--mora-surface-muted)">locked</span><span>${escapeHtml(s.name)}</span></span>`,
      );
    unlockChips.innerHTML = [...chips, ...locked].join("");
  }

  writeStateToHash(state);
}

// Mount Suite Hub once
renderSuiteHub(viewHub, (text) => copyText(text, `Copied: ${text}`));

// Event Listeners
tabSim.addEventListener("click", () => {
  state.view = "sim";
  syncControlsFromState();
  writeStateToHash(state);
});

tabHub.addEventListener("click", () => {
  state.view = "hub";
  syncControlsFromState();
  writeStateToHash(state);
});

brandLink.addEventListener("click", (e) => {
  e.preventDefault();
  state.view = "sim";
  syncControlsFromState();
  writeStateToHash(state);
});

themeToggle.addEventListener("click", () => {
  currentTheme = currentTheme === "light" ? "dark" : "light";
  try {
    localStorage.setItem(THEME_STORAGE_KEY, currentTheme);
  } catch {
    // ignore storage errors
  }
  syncThemeButton();
});

ctrlPreset.addEventListener("change", () => {
  if (ctrlPreset.value === "__custom__") return;
  customCurriculum = null;
  optCustom.disabled = true;
  state.presetId = ctrlPreset.value;
  runAndRender();
});

const bindSlider = (el: HTMLInputElement, onChange: (v: number) => void): void => {
  el.addEventListener("input", () => {
    onChange(Number(el.value));
    syncControlsFromState();
    runAndRender();
  });
};

bindSlider(ctrlDays, (v) => (state.days = Math.round(v)));
bindSlider(ctrlNew, (v) => (state.newPerDay = Math.round(v)));
bindSlider(ctrlRetention, (v) => (state.targetRetention = v));
bindSlider(ctrlAccuracy, (v) => (state.accuracy = v));
bindSlider(ctrlCap, (v) => (state.reviewCap = Math.round(v)));
bindSlider(ctrlBurnout, (v) => (state.burnoutThreshold = Math.round(v)));
bindSlider(ctrlGate, (v) => (state.unlockAccuracy = v));

document.querySelectorAll<HTMLButtonElement>(".algo-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const algo = chip.dataset.algo as AlgorithmName;
    if (state.algorithms.includes(algo)) {
      if (state.algorithms.length === 1) {
        showToast("Keep at least one scheduler enabled");
        return;
      }
      state.algorithms = state.algorithms.filter((a) => a !== algo);
    } else {
      const order: AlgorithmName[] = ["fsrs6", "sm2", "leitner"];
      state.algorithms = order.filter((a) => a === algo || state.algorithms.includes(a));
    }
    syncControlsFromState();
    runAndRender();
  });
});

ctrlWeights.addEventListener("input", () => {
  state.customWeightsText = ctrlWeights.value;
  runAndRender();
});

document.getElementById("btn-reset-weights")?.addEventListener("click", () => {
  state.customWeightsText = DEFAULT_FSRS6_WEIGHTS.join(", ");
  ctrlWeights.value = state.customWeightsText;
  runAndRender();
  showToast("Restored default FSRS-6 weights");
});

document.getElementById("btn-load-yaml")?.addEventListener("click", () => {
  try {
    const loaded = loadCurriculumFromString(ctrlYaml.value);
    customCurriculum = loaded;
    optCustom.disabled = false;
    optCustom.textContent = `Custom: ${loaded.name}`;
    yamlError.classList.add("hidden");
    syncControlsFromState();
    runAndRender();
    showToast(`Loaded "${loaded.name}"`);
  } catch (err) {
    yamlError.textContent = err instanceof Error ? err.message : String(err);
    yamlError.classList.remove("hidden");
  }
});

document.getElementById("btn-clear-yaml")?.addEventListener("click", () => {
  customCurriculum = null;
  optCustom.disabled = true;
  yamlError.classList.add("hidden");
  syncControlsFromState();
  runAndRender();
  showToast("Switched back to built-in preset");
});

document.getElementById("btn-share")?.addEventListener("click", () => {
  writeStateToHash(state);
  copyText(window.location.href, "Share link copied to clipboard");
});

document.getElementById("btn-csv")?.addEventListener("click", () => {
  if (!lastComparison) return;
  downloadFile(
    `mora-sim-${lastComparison.curriculum.id}.csv`,
    formatCsv(lastComparison),
    "text/csv;charset=utf-8",
  );
  showToast("Exported CSV");
});

document.getElementById("btn-json")?.addEventListener("click", () => {
  if (!lastComparison) return;
  downloadFile(
    `mora-sim-${lastComparison.curriculum.id}.json`,
    formatJson(lastComparison),
    "application/json;charset=utf-8",
  );
  showToast("Exported JSON");
});

document.getElementById("btn-svg")?.addEventListener("click", () => {
  if (!lastComparison) return;
  downloadFile(
    `mora-sim-${lastComparison.curriculum.id}.svg`,
    formatSvg(lastComparison),
    "image/svg+xml;charset=utf-8",
  );
  showToast("Exported standalone SVG");
});

document.getElementById("btn-reset")?.addEventListener("click", () => {
  customCurriculum = null;
  optCustom.disabled = true;
  yamlError.classList.add("hidden");
  state = { ...DEFAULT_STATE, algorithms: [...DEFAULT_STATE.algorithms] };
  syncControlsFromState();
  runAndRender();
  showToast("Reset to default parameters");
});

// Boot
syncThemeButton();
syncControlsFromState();
runAndRender();
