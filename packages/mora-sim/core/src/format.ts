// SPDX-License-Identifier: MIT
import type { AlgorithmName, ComparisonResult } from "./types.js";

const ALGO_LABELS: Record<AlgorithmName, string> = {
  fsrs6: "FSRS-6",
  sm2: "SM-2",
  leitner: "Leitner",
};

const ALGO_COLORS: Record<AlgorithmName, { stroke: string; dash: string }> = {
  fsrs6: { stroke: "#24406A", dash: "" },
  sm2: { stroke: "#B37419", dash: "6 4" },
  leitner: { stroke: "#6B7280", dash: "2 4" },
};

function padRight(str: string, width: number): string {
  return str.length >= width ? str : str + " ".repeat(width - str.length);
}

function padLeft(str: string, width: number): string {
  return str.length >= width ? str : " ".repeat(width - str.length) + str;
}

/**
 * Format comparison KPIs as a clean terminal ASCII table.
 */
export function formatTable(comparison: ComparisonResult): string {
  const { curriculum, options, algorithms, results } = comparison;
  const headerLines = [
    `Mora Sim — ${curriculum.name} (${curriculum.id})`,
    `Horizon: ${options.days}d | New/day: ${options.newPerDay} | Target R: ${(options.targetRetention * 100).toFixed(0)}% | Accuracy: ${options.accuracy.toFixed(2)}x | Cap: ${options.reviewCap} | Burnout: ${options.burnoutThreshold} | Seed: ${options.seed}`,
    "",
  ];

  const cols = [
    { label: "Algorithm", width: 10, align: "left" as const },
    { label: "Total Load", width: 10, align: "right" as const },
    { label: "Avg/Day", width: 8, align: "right" as const },
    { label: "Peak", width: 6, align: "right" as const },
    { label: "Avg R", width: 7, align: "right" as const },
    { label: "Final R", width: 8, align: "right" as const },
    { label: "Mastered", width: 12, align: "right" as const },
    { label: "Burnout", width: 8, align: "right" as const },
    { label: "Max Bklg", width: 9, align: "right" as const },
    { label: "Hours", width: 7, align: "right" as const },
  ];

  const divider = cols.map((c) => "-".repeat(c.width)).join("-+-");
  const header = cols
    .map((c) => (c.align === "left" ? padRight(c.label, c.width) : padLeft(c.label, c.width)))
    .join(" | ");

  if (algorithms.length === 0) {
    return [...headerLines, header, divider, "(no algorithms selected)"].join("\n");
  }

  const rows = algorithms.map((algo) => {
    const res = results[algo];
    if (!res) return "";
    const k = res.kpis;
    const totalLoad = k.totalReviews + k.totalNewCards;
    const vals = [
      ALGO_LABELS[algo],
      totalLoad.toLocaleString("en-US"),
      k.avgDailyReviews.toFixed(1),
      String(k.peakDailyReviews),
      `${(k.avgRetention * 100).toFixed(1)}%`,
      `${(k.finalRetention * 100).toFixed(1)}%`,
      `${k.masteredCards}/${k.totalCards}`,
      `${k.burnoutDays}d`,
      String(k.maxBacklog),
      (k.totalMinutes / 60).toFixed(1),
    ];
    return vals
      .map((v, idx) =>
        cols[idx].align === "left" ? padRight(v, cols[idx].width) : padLeft(v, cols[idx].width),
      )
      .join(" | ");
  });

  const primaryAlgo = algorithms[0];
  const unlockSummary =
    results[primaryAlgo]?.unlockEvents.map((e) => `${e.stageId}@d${e.day}`).join(", ") ?? "";

  return [
    ...headerLines,
    header,
    divider,
    ...rows,
    "",
    `Total Load = reviews + new cards | Avg/Day = Total Load / ${options.days}d`,
    `Stage unlocks (${ALGO_LABELS[primaryAlgo]}): ${unlockSummary || "none"}`,
  ].join("\n");
}

/**
 * Format daily time series as CSV.
 */
export function formatCsv(comparison: ComparisonResult): string {
  const { algorithms, results } = comparison;
  const header = [
    "algorithm",
    "day",
    "new_cards",
    "reviews",
    "total_load",
    "lapses",
    "backlog",
    "retention",
    "unlocked_cards",
    "introduced_cards",
    "mastered_cards",
    "minutes",
    "burnout",
  ].join(",");

  const lines = [header];
  for (const algo of algorithms) {
    const res = results[algo];
    if (!res) continue;
    for (const p of res.daily) {
      lines.push(
        [
          algo,
          p.day,
          p.newCards,
          p.reviews,
          p.totalLoad,
          p.lapses,
          p.backlog,
          p.retention.toFixed(4),
          p.unlockedCards,
          p.introducedCards,
          p.masteredCards,
          p.minutes.toFixed(2),
          p.burnout ? 1 : 0,
        ].join(","),
      );
    }
  }
  return lines.join("\n") + "\n";
}

/**
 * Format comparison result as pretty JSON.
 */
export function formatJson(comparison: ComparisonResult): string {
  return JSON.stringify(comparison, null, 2);
}

/**
 * Escape XML text for SVG rendering.
 */
function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildSvgIdPrefix(comparison: ComparisonResult): string {
  const slug = comparison.curriculum.id.replace(/[^a-zA-Z0-9_-]/g, "-") || "chart";
  const algoTag = comparison.algorithms.length > 0 ? comparison.algorithms.join("-") : "none";
  return `mora-sim-${slug}-${comparison.options.days}d-${comparison.options.seed}-${algoTag}`;
}

/**
 * Render a standalone brand-compliant Washi Light SVG chart of Daily Review Load.
 */
export function formatSvg(comparison: ComparisonResult, width = 880, height = 396): string {
  const { curriculum, options, algorithms, results } = comparison;
  // Separate legend row below title prevents overlap with long curriculum names.
  const pad = { top: 76, right: 28, bottom: 48, left: 56 };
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
  const yMax = Math.ceil(maxLoad / 20) * 20 || 100;
  const xScale = (day: number) =>
    pad.left + ((day - 1) / Math.max(options.days - 1, 1)) * plotW;
  const yScale = (val: number) => pad.top + plotH - (val / yMax) * plotH;

  const yTicks = 5;
  const gridLines: string[] = [];
  for (let i = 0; i <= yTicks; i++) {
    const val = Math.round((yMax / yTicks) * i);
    const y = yScale(val);
    gridLines.push(
      `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" stroke="#D8D0C2" stroke-width="1"/>`,
    );
    gridLines.push(
      `<text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="11" fill="#5C5852">${val}</text>`,
    );
  }

  const xTickDays = new Set<number>();
  const xTickCount = Math.min(6, Math.max(options.days - 1, 1));
  if (options.days <= 1) {
    xTickDays.add(1);
  } else {
    for (let i = 0; i <= xTickCount; i++) {
      xTickDays.add(Math.round(1 + ((options.days - 1) * i) / xTickCount));
    }
  }
  for (const day of xTickDays) {
    const x = xScale(day);
    gridLines.push(
      `<text x="${x.toFixed(1)}" y="${pad.top + plotH + 22}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="#5C5852">D${day}</text>`,
    );
  }

  const burnoutY = yScale(Math.min(options.burnoutThreshold, yMax));
  const pillY = Math.max(pad.top + 2, burnoutY - 19);
  const burnoutBand =
    options.burnoutThreshold < yMax
      ? `<rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${Math.max(0, burnoutY - pad.top).toFixed(1)}" fill="#C83E2B" fill-opacity="0.09"/>` +
        `<line x1="${pad.left}" y1="${burnoutY.toFixed(1)}" x2="${pad.left + plotW}" y2="${burnoutY.toFixed(1)}" stroke="#C83E2B" stroke-width="1.25" stroke-dasharray="5 4"/>` +
        `<rect x="${pad.left + plotW - 156}" y="${pillY.toFixed(1)}" width="150" height="16" rx="8" fill="#F7F4EE" fill-opacity="0.92" stroke="#C83E2B" stroke-opacity="0.35"/>` +
        `<text x="${pad.left + plotW - 81}" y="${(pillY + 11.5).toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10.5" font-weight="500" fill="#C83E2B">Burnout threshold (${options.burnoutThreshold})</text>`
      : "";

  const seriesPaths = algorithms
    .map((algo) => {
      const res = results[algo];
      if (!res) return "";
      const style = ALGO_COLORS[algo];
      const d = res.daily
        .map((p, idx) => `${idx === 0 ? "M" : "L"}${xScale(p.day).toFixed(1)},${yScale(p.totalLoad).toFixed(1)}`)
        .join(" ");
      const dashAttr = style.dash ? ` stroke-dasharray="${style.dash}"` : "";
      const strokeW = algo === "fsrs6" ? 2.5 : 2;
      return `<path d="${d}" fill="none" stroke="${style.stroke}" stroke-width="${strokeW}" stroke-linejoin="round" stroke-linecap="round"${dashAttr}/>`;
    })
    .join("\n  ");

  const legendItems = algorithms
    .map((algo, idx) => {
      const style = ALGO_COLORS[algo];
      const x = pad.left + idx * 96;
      const dashAttr = style.dash ? ` stroke-dasharray="${style.dash}"` : "";
      return (
        `<line x1="${x}" y1="53" x2="${x + 22}" y2="53" stroke="${style.stroke}" stroke-width="2.5"${dashAttr}/>` +
        `<text x="${x + 28}" y="57" font-family="Inter, sans-serif" font-size="11.5" font-weight="500" fill="#1A1917">${ALGO_LABELS[algo]}</text>`
      );
    })
    .join("\n  ");

  const displayTitle =
    curriculum.name.length > 56 ? `${curriculum.name.slice(0, 55)}…` : curriculum.name;
  const idPrefix = buildSvgIdPrefix(comparison);
  const titleId = `${idPrefix}-title`;
  const descId = `${idPrefix}-desc`;
  const algoSummary =
    algorithms.length > 0 ? algorithms.map((a) => ALGO_LABELS[a]).join(", ") : "no algorithms";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="${titleId} ${descId}">
  <title id="${titleId}">${escapeXml(curriculum.name)} — Daily Review Load</title>
  <desc id="${descId}">Simulated daily reviews over ${options.days} days comparing ${algoSummary} at ${(options.targetRetention * 100).toFixed(0)}% target retention.</desc>
  <rect width="${width}" height="${height}" rx="12" fill="#F7F4EE" stroke="#D8D0C2"/>
  <text x="${pad.left}" y="32" font-family="Instrument Serif, Georgia, serif" font-size="22" fill="#1A1917">${escapeXml(displayTitle)} · Daily Load</text>
  ${legendItems}
  ${gridLines.join("\n  ")}
  ${burnoutBand}
  ${seriesPaths}
  <text x="${pad.left + plotW / 2}" y="${height - 10}" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" fill="#5C5852">Study Day (${options.newPerDay} new/day · ${(options.targetRetention * 100).toFixed(0)}% target retention · seed ${options.seed})</text>
</svg>`;
}
