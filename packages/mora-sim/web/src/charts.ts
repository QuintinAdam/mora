// SPDX-License-Identifier: MIT
import type { AlgorithmName, ComparisonResult } from "@mora-jp/sim";

const ALGO_META: Record<
  AlgorithmName,
  { label: string; colorVar: string; dash: string; width: number }
> = {
  fsrs6: { label: "FSRS-6", colorVar: "var(--mora-ai)", dash: "", width: 2.5 },
  sm2: { label: "SM-2", colorVar: "var(--mora-kitsune)", dash: "6 4", width: 2 },
  leitner: { label: "Leitner", colorVar: "var(--mora-slate)", dash: "2 4", width: 2 },
};

function createTooltipController(
  container: HTMLElement,
  svg: SVGSVGElement,
  crosshair: SVGLineElement,
  padLeft: number,
  plotW: number,
  days: number,
  renderContent: (dayIndex: number) => string,
): void {
  const tooltip = document.createElement("div");
  tooltip.className = "chart-tooltip hidden";
  container.appendChild(tooltip);
  container.tabIndex = 0;

  let activeIdx: number | null = null;

  const hide = (): void => {
    activeIdx = null;
    crosshair.setAttribute("opacity", "0");
    tooltip.classList.add("hidden");
  };

  const showAtIndex = (dayIdx: number): void => {
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0) return;
    const vbWidth = svg.viewBox.baseVal.width || rect.width;
    const clampedIdx = Math.min(Math.max(dayIdx, 0), Math.max(days - 1, 0));
    activeIdx = clampedIdx;
    const snappedX =
      days <= 1 ? padLeft + plotW / 2 : padLeft + (clampedIdx / (days - 1)) * plotW;

    crosshair.setAttribute("x1", snappedX.toFixed(1));
    crosshair.setAttribute("x2", snappedX.toFixed(1));
    crosshair.setAttribute("opacity", "1");

    tooltip.innerHTML = renderContent(clampedIdx);
    tooltip.classList.remove("hidden");

    const pxX = (snappedX / vbWidth) * rect.width;
    const tipWidth = Math.min(tooltip.offsetWidth || 180, Math.max(120, rect.width - 16));
    const placeLeft = pxX + 16 + tipWidth > rect.width;
    const rawLeft = placeLeft ? pxX - tipWidth - 14 : pxX + 14;
    tooltip.style.left = `${Math.max(8, Math.min(rawLeft, Math.max(8, rect.width - tipWidth - 8)))}px`;
  };

  const onMove = (ev: PointerEvent): void => {
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0) return;
    const vbWidth = svg.viewBox.baseVal.width || rect.width;
    const svgX = ((ev.clientX - rect.left) / rect.width) * vbWidth;
    if (svgX < padLeft || svgX > padLeft + plotW) {
      hide();
      return;
    }
    const frac = (svgX - padLeft) / Math.max(plotW, 1);
    const dayIdx =
      days <= 1 ? 0 : Math.min(Math.max(Math.round(frac * (days - 1)), 0), days - 1);
    showAtIndex(dayIdx);
  };

  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === "Escape") {
      hide();
      return;
    }
    if (ev.key === "Home") {
      ev.preventDefault();
      showAtIndex(0);
      return;
    }
    if (ev.key === "End") {
      ev.preventDefault();
      showAtIndex(Math.max(days - 1, 0));
      return;
    }
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
      ev.preventDefault();
      const step = ev.shiftKey ? 10 : 1;
      const base = activeIdx ?? (ev.key === "ArrowRight" ? -step : days);
      showAtIndex(ev.key === "ArrowRight" ? base + step : base - step);
    }
  };

  svg.addEventListener("pointermove", onMove);
  svg.addEventListener("pointerleave", hide);
  container.addEventListener("keydown", onKeyDown);
  container.addEventListener("blur", hide);
}

function uniqueXTickDays(days: number): number[] {
  if (days <= 1) return [1];
  const tickSet = new Set<number>();
  const xTicks = Math.min(6, days - 1);
  for (let i = 0; i <= xTicks; i++) {
    tickSet.add(Math.round(1 + ((days - 1) * i) / xTicks));
  }
  return Array.from(tickSet);
}

/**
 * Render interactive Daily Review Load chart with burnout threshold band & crosshair tooltip.
 */
export function renderLoadChart(container: HTMLElement, comparison: ComparisonResult): void {
  container.innerHTML = "";
  const { options, algorithms, results } = comparison;
  const width = 880;
  const height = 300;
  const pad = { top: 20, right: 20, bottom: 38, left: 50 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  let maxLoad = options.burnoutThreshold * 1.15;
  for (const algo of algorithms) {
    const res = results[algo];
    if (!res) continue;
    for (const p of res.daily) {
      if (p.totalLoad > maxLoad) maxLoad = p.totalLoad;
    }
  }
  const yMax = Math.max(40, Math.ceil(maxLoad / 20) * 20);
  const xScale = (day: number) =>
    pad.left + ((day - 1) / Math.max(options.days - 1, 1)) * plotW;
  const yScale = (val: number) => pad.top + plotH - (val / yMax) * plotH;

  const gridLines: string[] = [];
  for (let i = 0; i <= 4; i++) {
    const val = Math.round((yMax / 4) * i);
    const y = yScale(val);
    gridLines.push(
      `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" stroke="var(--mora-border)" stroke-width="1"/>`,
    );
    gridLines.push(
      `<text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="11" fill="var(--mora-ink-muted)">${val}</text>`,
    );
  }

  for (const day of uniqueXTickDays(options.days)) {
    const x = xScale(day);
    gridLines.push(
      `<text x="${x.toFixed(1)}" y="${pad.top + plotH + 22}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="var(--mora-ink-muted)">D${day}</text>`,
    );
  }

  const burnY = yScale(Math.min(options.burnoutThreshold, yMax));
  const burnLabel = `Burnout (${options.burnoutThreshold})`;
  const pillW = Math.max(92, burnLabel.length * 6.8 + 18);
  const pillX = pad.left + plotW - pillW - 6;
  const pillY = Math.max(pad.top + 3, burnY - 21);
  const burnoutBand =
    options.burnoutThreshold < yMax
      ? `<rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${Math.max(0, burnY - pad.top).toFixed(1)}" fill="var(--mora-shu)" fill-opacity="0.1"/>` +
        `<line x1="${pad.left}" y1="${burnY.toFixed(1)}" x2="${pad.left + plotW}" y2="${burnY.toFixed(1)}" stroke="var(--mora-shu)" stroke-width="1.25" stroke-dasharray="5 4"/>`
      : "";
  const burnoutPill =
    options.burnoutThreshold < yMax
      ? `<rect x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="17" rx="8.5" fill="var(--mora-surface)" fill-opacity="0.96" stroke="var(--mora-shu)" stroke-opacity="0.5" stroke-width="1"/>` +
        `<text x="${(pillX + pillW / 2).toFixed(1)}" y="${(pillY + 12).toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10.5" font-weight="600" fill="var(--mora-shu)">${burnLabel}</text>`
      : "";

  const paths = algorithms
    .map((algo) => {
      const res = results[algo];
      if (!res) return "";
      const meta = ALGO_META[algo];
      const d = res.daily
        .map(
          (p, i) =>
            `${i === 0 ? "M" : "L"}${xScale(p.day).toFixed(1)},${yScale(p.totalLoad).toFixed(1)}`,
        )
        .join(" ");
      const dash = meta.dash ? ` stroke-dasharray="${meta.dash}"` : "";
      return `<path d="${d}" fill="none" stroke="${meta.colorVar}" stroke-width="${meta.width}" stroke-linejoin="round" stroke-linecap="round"${dash}/>`;
    })
    .join("");

  const algoNames = algorithms.map((a) => ALGO_META[a].label).join(", ");
  container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="chart-load-title chart-load-desc">
    <title id="chart-load-title">Daily Review Load</title>
    <desc id="chart-load-desc">Scheduled reviews plus new cards per day over ${options.days} days comparing ${algoNames} against a burnout threshold of ${options.burnoutThreshold}.</desc>
    ${gridLines.join("")}
    ${burnoutBand}
    ${paths}
    ${burnoutPill}
    <line class="crosshair" x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="var(--mora-ink-muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
  </svg>`;

  const svg = container.querySelector("svg") as SVGSVGElement;
  const crosshair = svg.querySelector(".crosshair") as SVGLineElement;

  createTooltipController(container, svg, crosshair, pad.left, plotW, options.days, (idx) => {
    const day = idx + 1;
    const rows = algorithms
      .map((algo) => {
        const p = results[algo]?.daily[idx];
        if (!p) return "";
        const meta = ALGO_META[algo];
        const flag = p.burnout ? ` <span style="color:var(--mora-shu)">▲</span>` : "";
        const bklg = p.backlog > 0 ? ` <span style="color:var(--mora-ink-muted)">(+${p.backlog})</span>` : "";
        return `<div class="chart-tooltip-row">
          <span><span class="chart-tooltip-dot" style="background:${meta.colorVar}"></span>${meta.label}</span>
          <span><strong>${p.totalLoad}</strong>${bklg}${flag}</span>
        </div>`;
      })
      .join("");
    return `<div class="chart-tooltip-day">Day ${day} · Reviews + New</div>${rows}`;
  });
}

/**
 * Render interactive Retention & Cumulative Mastery chart.
 */
export function renderRetentionChart(container: HTMLElement, comparison: ComparisonResult): void {
  container.innerHTML = "";
  const { options, algorithms, results } = comparison;
  const primaryAlgo = algorithms[0];
  const primaryRes = results[primaryAlgo];
  const width = 880;
  const height = 270;
  const pad = { top: 20, right: 48, bottom: 38, left: 50 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  // Left axis: dynamic floor when fleet retrievability dips below 65% so curves never flatline
  let minObservedR = 1;
  for (const algo of algorithms) {
    const res = results[algo];
    if (!res) continue;
    for (const p of res.daily) {
      if (p.retention < minObservedR) minObservedR = p.retention;
    }
  }
  const rMin =
    minObservedR < 0.65 ? Math.max(0, Math.floor((minObservedR - 0.04) * 20) / 20) : 0.65;
  const rMax = 1.0;
  const xScale = (day: number) =>
    pad.left + ((day - 1) / Math.max(options.days - 1, 1)) * plotW;
  const yRet = (r: number) =>
    pad.top + plotH - ((Math.min(Math.max(r, rMin), rMax) - rMin) / (rMax - rMin)) * plotH;
  const yMast = (frac: number) => pad.top + plotH - Math.min(Math.max(frac, 0), 1) * plotH;

  const gridLines: string[] = [];
  for (let i = 0; i <= 4; i++) {
    const rVal = rMin + ((rMax - rMin) * i) / 4;
    const y = yRet(rVal);
    gridLines.push(
      `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" stroke="var(--mora-border)" stroke-width="1"/>`,
    );
    gridLines.push(
      `<text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="11" fill="var(--mora-ink-muted)">${Math.round(rVal * 100)}%</text>`,
    );
    gridLines.push(
      `<text x="${pad.left + plotW + 8}" y="${(y + 4).toFixed(1)}" text-anchor="start" font-family="IBM Plex Mono, monospace" font-size="10.5" fill="var(--mora-matcha)">${i * 25}%</text>`,
    );
  }

  for (const day of uniqueXTickDays(options.days)) {
    const x = xScale(day);
    gridLines.push(
      `<text x="${x.toFixed(1)}" y="${pad.top + plotH + 22}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="var(--mora-ink-muted)">D${day}</text>`,
    );
  }

  // Subtle Matcha mastery area for primary algorithm
  let masteryArea = "";
  if (primaryRes && primaryRes.kpis.totalCards > 0) {
    const total = primaryRes.kpis.totalCards;
    const pts = primaryRes.daily
      .map((p) => `${xScale(p.day).toFixed(1)},${yMast(p.masteredCards / total).toFixed(1)}`)
      .join(" L");
    const lastX = xScale(options.days).toFixed(1);
    const baseY = (pad.top + plotH).toFixed(1);
    masteryArea =
      `<path d="M${pad.left},${baseY} L${pts} L${lastX},${baseY} Z" fill="var(--mora-matcha)" fill-opacity="0.11"/>` +
      `<path d="M${pts}" fill="none" stroke="var(--mora-matcha)" stroke-width="1.5" stroke-opacity="0.7"/>`;
  }

  // Target retention line
  const targetY = yRet(options.targetRetention);
  const targetLine =
    `<line x1="${pad.left}" y1="${targetY.toFixed(1)}" x2="${pad.left + plotW}" y2="${targetY.toFixed(1)}" stroke="var(--mora-matcha)" stroke-width="1.4" stroke-dasharray="4 4"/>` +
    `<text x="${pad.left + 8}" y="${Math.max(pad.top + 12, targetY - 5).toFixed(1)}" font-family="Inter, sans-serif" font-size="10.5" font-weight="500" fill="var(--mora-matcha)">Target R (${Math.round(options.targetRetention * 100)}%)</text>`;

  const retentionPaths = algorithms
    .map((algo) => {
      const res = results[algo];
      if (!res) return "";
      const meta = ALGO_META[algo];
      const d = res.daily
        .map(
          (p, i) =>
            `${i === 0 ? "M" : "L"}${xScale(p.day).toFixed(1)},${yRet(p.retention).toFixed(1)}`,
        )
        .join(" ");
      const dash = meta.dash ? ` stroke-dasharray="${meta.dash}"` : "";
      return `<path d="${d}" fill="none" stroke="${meta.colorVar}" stroke-width="${meta.width}" stroke-linejoin="round" stroke-linecap="round"${dash}/>`;
    })
    .join("");

  const retAlgoNames = algorithms.map((a) => ALGO_META[a].label).join(", ");
  container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="chart-ret-title chart-ret-desc">
    <title id="chart-ret-title">Fleet Retrievability &amp; Cumulative Mastery</title>
    <desc id="chart-ret-desc">End-of-day fleet retrievability (left axis) for ${retAlgoNames} overlaid with cumulative mastered cards for ${ALGO_META[primaryAlgo]?.label ?? "primary"} (right axis) over ${options.days} days.</desc>
    ${gridLines.join("")}
    ${masteryArea}
    ${targetLine}
    ${retentionPaths}
    <line class="crosshair" x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="var(--mora-ink-muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
  </svg>`;

  const svg = container.querySelector("svg") as SVGSVGElement;
  const crosshair = svg.querySelector(".crosshair") as SVGLineElement;

  createTooltipController(container, svg, crosshair, pad.left, plotW, options.days, (idx) => {
    const day = idx + 1;
    const rows = algorithms
      .map((algo) => {
        const p = results[algo]?.daily[idx];
        if (!p) return "";
        const meta = ALGO_META[algo];
        const passNote =
          p.reviewRetention !== undefined
            ? ` <span style="color:var(--mora-ink-muted)">(pass ${Math.round(p.reviewRetention * 100)}%)</span>`
            : "";
        return `<div class="chart-tooltip-row">
          <span><span class="chart-tooltip-dot" style="background:${meta.colorVar}"></span>${meta.label}</span>
          <span><strong>${(p.retention * 100).toFixed(1)}%</strong>${passNote}</span>
        </div>`;
      })
      .join("");
    const primaryPt = primaryRes?.daily[idx];
    const masteredRow = primaryPt
      ? `<div class="chart-tooltip-row" style="margin-top:3px;border-top:1px dashed var(--mora-border);padding-top:3px">
          <span><span class="chart-tooltip-dot" style="background:var(--mora-matcha)"></span>Mastered (${ALGO_META[primaryAlgo].label})</span>
          <span><strong>${primaryPt.masteredCards}/${primaryRes.kpis.totalCards}</strong></span>
        </div>`
      : "";
    return `<div class="chart-tooltip-day">Day ${day} · Fleet Retrievability</div>${rows}${masteredRow}`;
  });
}
