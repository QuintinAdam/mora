// SPDX-License-Identifier: MIT

/**
 * Master 3-beat Mora contour emblem on a 64x64 integer grid (rx="14").
 * Uses CSS variables so it adapts cleanly between Washi Light & Sumi Dark.
 */
export function masterEmblemSvg(className = "brand-emblem"): string {
  return `<svg class="${className}" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="Mora Suite 3-beat contour emblem">
  <rect x="2" y="2" width="60" height="60" rx="14" fill="var(--mora-surface)" stroke="var(--mora-ink)" stroke-width="2.5"/>
  <polyline points="16,40 32,22 48,40" fill="none" stroke="var(--mora-ai)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
  <line x1="32" y1="22" x2="48" y2="40" stroke="var(--mora-shu)" stroke-width="3.5" stroke-linecap="round"/>
  <circle cx="16" cy="40" r="4.5" fill="var(--mora-ai)"/>
  <circle cx="32" cy="22" r="4.5" fill="var(--mora-ai)"/>
  <circle cx="48" cy="40" r="4.5" fill="var(--mora-shu)"/>
  <polyline points="39,20 45,20 45,27" fill="none" stroke="var(--mora-shu)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

/**
 * Package sub-badges sharing the exact 64x64 container grid from BRAND_GUIDE.md.
 */
export function badgeKanaSvg(className = "pkg-badge"): string {
  return `<svg class="${className}" viewBox="0 0 64 64" width="48" height="48" role="img" aria-label="mora-kana badge">
  <rect x="2" y="2" width="60" height="60" rx="14" fill="var(--mora-surface)" stroke="var(--mora-border)" stroke-width="2"/>
  <rect x="12" y="51" width="40" height="4" rx="2" fill="var(--mora-shu)"/>
  <rect x="15" y="28" width="7" height="16" rx="3" fill="var(--mora-ink)"/>
  <rect x="26" y="20" width="7" height="24" rx="3" fill="var(--mora-shu)"/>
  <rect x="37" y="28" width="7" height="16" rx="3" fill="var(--mora-ink)"/>
  <circle cx="48" cy="18" r="4" fill="var(--mora-shu)"/>
</svg>`;
}

export function badgeSpeechSvg(className = "pkg-badge"): string {
  return `<svg class="${className}" viewBox="0 0 64 64" width="48" height="48" role="img" aria-label="mora-speech badge">
  <rect x="2" y="2" width="60" height="60" rx="14" fill="var(--mora-surface)" stroke="var(--mora-border)" stroke-width="2"/>
  <rect x="12" y="51" width="40" height="4" rx="2" fill="var(--mora-ai)"/>
  <polyline points="14,38 26,20 38,20 50,38" fill="none" stroke="var(--mora-ai)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <line x1="38" y1="20" x2="50" y2="38" stroke="var(--mora-shu)" stroke-width="3" stroke-linecap="round"/>
  <circle cx="14" cy="38" r="4" fill="var(--mora-ai)"/>
  <circle cx="26" cy="20" r="4" fill="var(--mora-ai)"/>
  <circle cx="38" cy="20" r="4" fill="var(--mora-ai)"/>
  <circle cx="50" cy="38" r="4" fill="var(--mora-surface)" stroke="var(--mora-slate)" stroke-width="2" stroke-dasharray="2 1.8"/>
</svg>`;
}

export function badgeSimSvg(className = "pkg-badge"): string {
  return `<svg class="${className}" viewBox="0 0 64 64" width="48" height="48" role="img" aria-label="mora-sim badge">
  <rect x="2" y="2" width="60" height="60" rx="14" fill="var(--mora-surface)" stroke="var(--mora-border)" stroke-width="2"/>
  <rect x="12" y="51" width="40" height="4" rx="2" fill="var(--mora-matcha)"/>
  <path d="M13,41 C22,38 28,26 51,16" fill="none" stroke="var(--mora-matcha)" stroke-width="3.5" stroke-linecap="round"/>
  <line x1="13" y1="24" x2="51" y2="24" stroke="var(--mora-border)" stroke-width="1.5" stroke-dasharray="3 3"/>
  <circle cx="13" cy="41" r="3.5" fill="var(--mora-matcha)"/>
  <circle cx="51" cy="16" r="3.5" fill="var(--mora-matcha)"/>
</svg>`;
}
