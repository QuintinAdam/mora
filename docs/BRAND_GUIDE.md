# Mora Suite — Brand & Visual Identity Guide

> **Palette Aesthetic:** Japanese Modernist — warm *washi* bone paper, deep *sumi* ink, *shu* vermilion seal accents, and *ai* indigo technical precision.

---

## 1. Identity & Naming

- **Suite Name:** **Mora** (`拍` / モーラ)
- **Meaning:** A *mora* is the rhythmic timing unit of spoken Japanese — bridging writing (`mora-kana`), sound and pitch (`mora-speech`), and memory cadence over time (`mora-sim`).
- **Voice & Tone:** Calm, architectural, precise, developer-respectful. Avoid cluttered mascots or noisy neon; favor clear negative space, crisp typographic hierarchy, and immediately readable linguistic diagrams.

---

## 2. Color System

All color tokens support both **Washi Light** (default for docs, pitch SVGs embedded in light cards, and print) and **Sumi Dark** (default for dark-mode playgrounds, promo visuals, and dark apps), engineered for **WCAG AA** contrast (`>= 4.5:1` for body text, `>= 3:1` for large text and UI marks).

### Surfaces & Ink

| Token | Washi Light | Sumi Dark | Usage |
| --- | --- | --- | --- |
| `--mora-bg` | `#F7F4EE` (Washi Bone) | `#141519` (Sumi Ink) | Page background |
| `--mora-surface` | `#FFFFFF` (Washi Card) | `#1C1E24` (Charcoal Panel) | Cards, panels, modals |
| `--mora-surface-muted` | `#EAE4D9` (Warm Stone) | `#252831` (Slate Surface) | Controls, code headers, subtle pills |
| `--mora-border` | `#D8D0C2` | `#2C303A` (Hairline) | Dividers, gridlines, SVG frames |
| `--mora-ink` | `#1A1917` | `#F2EFE9` | Primary headings & body text |
| `--mora-ink-muted` | `#5C5852` | `#A2A6B0` | Captions, metadata, axis labels |

### Brand & Semantic Accents

| Token | Light Hex | Dark Hex | Meaning & Assignment |
| --- | --- | --- | --- |
| `--mora-shu` (**Shu Vermilion**) | `#C83E2B` | `#E05A47` | Brand primary seal, `mora-kana` badge, pitch downstep hook (`┐`), error/burnout highlights |
| `--mora-ai` (**Ai Indigo**) | `#24406A` | `#4A74B4` | `mora-speech` badge, pitch-contour line & filled mora nodes, **FSRS-6** curve |
| `--mora-matcha` (**Matcha Moss**) | `#3B7A57` | `#52A677` | `mora-sim` badge, matched morae, target retention met |
| `--mora-kitsune` (**Kitsune Ochre**) | `#B37419` | `#D99B3B` | Voicing/length warning highlights, **SM-2** comparison curve |
| `--mora-slate` (**Slate Gray**) | `#6B7280` | `#8E95A2` | **Leitner** baseline curve, trailing hollow particle outline, neutral metadata |

---

## 3. Typography

All recommended font families are open source under **SIL Open Font License 1.1 (OFL-1.1)**.

| Role | Primary Family | Fallback | Usage |
| --- | --- | --- | --- |
| **Display / Editorial** | `Instrument Serif` | `Georgia, serif` | Hero banners, suite tagline, playground masthead |
| **Latin UI & Body** | `Inter` | `system-ui, sans-serif` | Navigation, prose, buttons, controls |
| **Japanese Text** | `Noto Sans JP` | `Hiragino Kaku Gothic ProN, sans-serif` | Kana examples, furigana, word lists, pitch SVG labels |
| **Code & Linguistic Data** | `IBM Plex Mono` | `ui-monospace, monospace` | Romaji, CLI flags, API payloads, FSRS-6 weights |

**Sizing & Spacing Notes:**
- Keep Japanese kana labels at least `16px` (`1rem`) inside interactive diff spans and pitch SVGs for effortless diacritic legibility (`゛` vs `゜`).
- Use tabular numerals (`font-variant-numeric: tabular-nums`) on all simulator metrics, review counts, and error rates.

---

## 4. Emblem & Sub-Badge System

### Master Suite Emblem — The 3-Beat Mora Contour

Constructed on a `64×64` integer grid inside a soft-cornered square (`rx="14"`), evoking both a Japanese *hanko* seal and a 3-mora pitch contour (Low → High → Stepped-Down):

- **Stroke:** Crisp `3.5px` geometric polyline connecting three circular mora nodes:
  1. Left node (Low, `y=40`, `r=4.5`)
  2. Center node (High, `y=22`, `r=4.5`)
  3. Right node (Low, `y=40`, `r=4.5`, accented with a small horizontal-to-vertical downstep mark)
- **Light variant:** Sumi Ink frame or Washi Bone background with Ai Indigo contour and Shu Vermilion downstep accent.
- **Dark variant:** Charcoal Panel background with warm bone stroke, Indigo glow-free line, and Vermilion accent node.

### Package Sub-Badges

All three package badges share the exact same `64×64` container grid, differing only in accent bar color and inner glyph:

| Package | Accent | Minimalist Glyph Motif |
| --- | --- | --- |
| **`mora-kana`** | Shu Vermilion (`#C83E2B`) | Segmented mora beat bars with voicing accent dot |
| **`mora-speech`** | Ai Indigo (`#24406A` / `#4A74B4`) | Pitch-accent step contour with hollow trailing particle node |
| **`mora-sim`** | Matcha Moss (`#3B7A57` / `#52A677`) | Clean exponential retention/stability curve |

---

## 5. Component & Diagram Visual Standards

### 5.1 Pitch-Accent SVG Specification

- **Horizontal step (`moraWidth`):** `36px` (min `32px`), outer padding `16px` left/right.
- **Vertical baselines:** High line `y = 22px`, Low line `y = 48px` (ratio ≈ 1:2.2 for unmistakable contrast).
- **Nodes:**
  - Word morae: solid circle `r = 5px`, fill `--mora-ai`.
  - Trailing particle (e.g., `が`): hollow circle `r = 5px`, fill `--mora-surface`, stroke `--mora-slate`, `stroke-dasharray="2.5 2"`.
- **Lines:** Contour polyline `stroke-width="2.5"`, round joins/caps.
- **Downstep marker:** On the dropping segment from accent nucleus `k` to `k+1`, draw a crisp `2.5px` drop highlight in `--mora-shu` so learners immediately spot the nucleus.
- **Accessibility:** Every SVG includes `role="img"`, `<title>`, and `<desc>` (e.g., `"はし (箸): atamadaka pattern, downstep after mora 1"`).

### 5.2 Learner Diff Highlight Specification

Never rely on color alone to communicate mistake categories. Pair subtle tinted backgrounds with distinct underline styles and semantic `data-kind` / `aria-label` tags:

| Op / Kind | Color Cue | Non-Color Cue |
| --- | --- | --- |
| `match` | Subtle Matcha tint (`--mora-matcha` at 10%) | Clean baseline, no marker |
| `voicing` / `handakuten` / `bp_confusion` | Kitsune Ochre tint | Dotted bottom border + small `゛`/`゜` badge |
| `vowel_length_*` | Kitsune Ochre tint | Double underline + `ー` length badge |
| `sokuon_*` / `hatsuon_*` | Shu Vermilion tint | Wavy/dashed underline + compact label |
| `missing` | Shu Vermilion outline | Dashed placeholder box (`[ ]`) |
| `extra` | Slate/Vermilion tint | Strikethrough over unexpected mora |

### 5.3 Simulator Chart Specification

- **FSRS-6:** Solid `2.5px` stroke in **Ai Indigo** (`#24406A` light / `#4A74B4` dark).
- **SM-2:** Dashed `2px` (`6 4`) stroke in **Kitsune Ochre** (`#B37419` / `#D99B3B`).
- **Leitner:** Dotted `2px` (`2 4`) stroke in **Slate Gray** (`#6B7280` / `#8E95A2`).
- **Burnout threshold:** Soft **Shu Vermilion** translucent band (`8–12%` opacity) above the learner's daily review comfort limit.
- **Gridlines:** Thin `1px` `--mora-border`, zero chartjunk, direct series legends at top-right.

---

## 6. Media & Launch Asset Standards

| Asset | Path | Dimensions / Format | Notes |
| --- | --- | --- | --- |
| **Hero Banner** | `docs/hero-banner.png` | `1280×640` PNG | Sumi/Washi modernist split with Mora emblem, tagline, and minimal 3-package visual |
| **Social / OG Card** | `docs/og-card.png` | `1200×630` PNG | High-contrast preview card for GitHub & social embeds |
| **Promo Video** | `docs/promo/mora-demo.mp4` | `1920×1080` MP4, ~45s, H.264 | 3 acts: `mora-kana` diff → `mora-speech` furigana+pitch+TTS → `mora-sim` live sliders |
| **README Preview GIF** | `docs/promo/mora-preview.gif` | `960px` wide GIF, `< 8 MB` | Crisp looping highlights from the 45s demo |
| **Pitch SVG Gallery** | `docs/assets/pitch-gallery.svg` | Vector SVG | Side-by-side *heiban*, *atamadaka*, *nakadaka*, *odaka* examples |
| **Architecture Diagram** | `docs/assets/architecture.svg` | Vector SVG | Clean visual companion to `ARCHITECTURE.md` |
