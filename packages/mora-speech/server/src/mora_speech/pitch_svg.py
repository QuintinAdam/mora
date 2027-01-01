# SPDX-License-Identifier: MIT
"""Pitch-accent classification and accessible inline SVG contour renderer.

Visual geometry and color tokens match docs/BRAND_GUIDE.md section 5.1:
- moraWidth = 36px, horizontal padding = 16px
- High baseline y = 22px, Low baseline y = 48px
- Word nodes r = 5px (Ai Indigo); trailing particle hollow dashed circle
- Downstep drop segment highlighted in Shu Vermilion
- role="img", <title>, and <desc> accessibility annotations with XML escaping
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Literal
from xml.sax.saxutils import escape as sax_escape

from mora_speech.kana import segment_morae, to_hiragana

PitchPattern = Literal["heiban", "atamadaka", "nakadaka", "odaka", "unknown"]
PitchLevel = Literal["H", "L"]
SvgTheme = Literal["light", "dark", "monochrome"]

MORA_WIDTH = 36
PADDING_X = 16
HIGH_Y = 22
LOW_Y = 48
MID_Y = (HIGH_Y + LOW_Y) / 2
NODE_RADIUS = 5
LABEL_Y = 74
SVG_HEIGHT = 88


def _xml_escape(value: str) -> str:
    """Escape XML special characters including double and single quotes."""
    return sax_escape(value, entities={'"': "&quot;", "'": "&apos;"})


@dataclass(frozen=True, slots=True)
class ThemePalette:
    surface: str
    line: str
    node: str
    particle_fill: str
    particle_stroke: str
    downstep: str
    text: str
    muted_text: str
    guide: str


THEMES: dict[SvgTheme, ThemePalette] = {
    "light": ThemePalette(
        surface="#FFFFFF",
        line="#24406A",
        node="#24406A",
        particle_fill="#FFFFFF",
        particle_stroke="#6B7280",
        downstep="#C83E2B",
        text="#1A1917",
        muted_text="#5C5852",
        guide="#D8D0C2",
    ),
    "dark": ThemePalette(
        surface="#1C1E24",
        line="#4A74B4",
        node="#4A74B4",
        particle_fill="#1C1E24",
        particle_stroke="#8E95A2",
        downstep="#E05A47",
        text="#F2EFE9",
        muted_text="#A2A6B0",
        guide="#2C303A",
    ),
    "monochrome": ThemePalette(
        surface="#FFFFFF",
        line="#1A1917",
        node="#1A1917",
        particle_fill="#FFFFFF",
        particle_stroke="#555555",
        downstep="#1A1917",
        text="#1A1917",
        muted_text="#555555",
        guide="#CCCCCC",
    ),
}


@dataclass(frozen=True, slots=True)
class PitchStep:
    mora: str
    level: PitchLevel
    is_particle: bool
    is_downstep: bool


def classify_pattern(accent: int | None, mora_count: int) -> PitchPattern:
    """Classify Tokyo pitch-accent nucleus into heiban/atamadaka/nakadaka/odaka."""
    if accent is None or mora_count <= 0:
        return "unknown"
    if accent == 0:
        return "heiban"
    if accent == 1:
        return "atamadaka"
    if accent == mora_count:
        return "odaka"
    if 2 <= accent < mora_count:
        return "nakadaka"
    return "unknown"


def build_pitch_steps(
    reading: str,
    accent: int | None,
    particle: str = "が",
) -> tuple[list[str], PitchPattern, list[PitchStep]]:
    """Compute segmented morae, accent pattern, and mora-by-mora H/L steps."""
    norm_reading = to_hiragana(reading.strip())
    morae = segment_morae(norm_reading)
    n = len(morae)
    pattern = classify_pattern(accent, n)
    clean_particle = to_hiragana(particle.strip()) if particle else ""

    levels: list[PitchLevel] = []
    downstep_idx: int | None = None

    if n == 0 or accent is None or pattern == "unknown":
        levels = ["L"] * n
    elif accent == 0:
        # Heiban: first mora L, remaining word morae (and particle) H.
        levels = ["L"] + ["H"] * (n - 1)
    elif accent == 1:
        # Atamadaka: first mora H, remaining word morae (and particle) L.
        levels = ["H"] + ["L"] * (n - 1)
        downstep_idx = 0
    else:
        # Nakadaka (2..N-1) or Odaka (N): first L, 2..accent H, rest L.
        levels = ["L"]
        for i in range(1, n):
            levels.append("H" if i < accent else "L")
        downstep_idx = accent - 1

    steps = [
        PitchStep(
            mora=mora,
            level=levels[idx],
            is_particle=False,
            is_downstep=(downstep_idx == idx),
        )
        for idx, mora in enumerate(morae)
    ]

    if clean_particle and n > 0:
        particle_level: PitchLevel = "H" if pattern == "heiban" else "L"
        steps.append(
            PitchStep(
                mora=clean_particle,
                level=particle_level,
                is_particle=True,
                is_downstep=False,
            )
        )

    return morae, pattern, steps


def _accessibility_text(
    reading: str,
    surface: str | None,
    pattern: PitchPattern,
    accent: int | None,
) -> tuple[str, str]:
    label = f"{reading} ({surface})" if surface else reading
    if pattern == "unknown" or accent is None:
        return f"{label}: unknown pitch pattern", f"{label}: pitch accent not specified"
    if pattern == "heiban":
        return f"{label}: heiban (0)", f"{label}: heiban pattern, no downstep"
    return (
        f"{label}: {pattern} ({accent})",
        f"{label}: {pattern} pattern, downstep after mora {accent}",
    )


def render_pitch_svg(
    reading: str,
    steps: list[PitchStep],
    pattern: PitchPattern,
    accent: int | None,
    surface: str | None = None,
    theme: SvgTheme = "light",
) -> str:
    """Render an accessible inline SVG pitch-accent diagram."""
    palette = THEMES.get(theme, THEMES["light"])
    norm_reading = to_hiragana(reading.strip())
    total_nodes = max(len(steps), 1)
    width = PADDING_X * 2 + MORA_WIDTH * total_nodes
    height = SVG_HEIGHT

    title_text, desc_text = _accessibility_text(norm_reading, surface, pattern, accent)
    esc_title = _xml_escape(title_text)
    esc_desc = _xml_escape(desc_text)
    esc_pattern = _xml_escape(pattern)
    esc_theme = _xml_escape(theme)
    accent_attr = "" if accent is None else str(accent)

    # Deterministic unique IDs per contour keep inline SVGs cacheable while
    # scoping aria-labelledby when multiple diagrams appear on the same page.
    id_seed = "|".join(
        [
            norm_reading,
            surface or "",
            pattern,
            accent_attr,
            theme,
            "".join(f"{s.mora}:{s.level}:{int(s.is_particle)}" for s in steps),
        ]
    )
    svg_uid = hashlib.sha256(id_seed.encode("utf-8")).hexdigest()[:8]
    title_id = f"mora-pitch-{svg_uid}-title"
    desc_id = f"mora-pitch-{svg_uid}-desc"

    parts: list[str] = [
        (
            f'<svg xmlns="http://www.w3.org/2000/svg" '
            f'role="img" '
            f'aria-labelledby="{title_id} {desc_id}" '
            f'width="{width}" height="{height}" '
            f'viewBox="0 0 {width} {height}" '
            f'data-theme="{esc_theme}" '
            f'data-pattern="{esc_pattern}" '
            f'data-accent="{_xml_escape(accent_attr)}" '
            f'font-family="Noto Sans JP, Hiragino Kaku Gothic ProN, sans-serif">'
        ),
        f'<title id="{title_id}">{esc_title}</title>',
        f'<desc id="{desc_id}">{esc_desc}</desc>',
        (
            f'<rect x="0" y="0" width="{width}" height="{height}" rx="8" '
            f'fill="{palette.surface}"/>'
        ),
        # Subtle high/low guide lines
        (
            f'<line x1="{PADDING_X}" y1="{HIGH_Y}" x2="{width - PADDING_X}" y2="{HIGH_Y}" '
            f'stroke="{palette.guide}" stroke-width="1" stroke-dasharray="2 4"/>'
        ),
        (
            f'<line x1="{PADDING_X}" y1="{LOW_Y}" x2="{width - PADDING_X}" y2="{LOW_Y}" '
            f'stroke="{palette.guide}" stroke-width="1" stroke-dasharray="2 4"/>'
        ),
    ]

    if steps:
        is_unknown = pattern == "unknown"
        coords: list[tuple[float, float]] = [
            (
                PADDING_X + MORA_WIDTH * idx + MORA_WIDTH / 2,
                float(MID_Y if is_unknown else (HIGH_Y if step.level == "H" else LOW_Y)),
            )
            for idx, step in enumerate(steps)
        ]

        # Base contour polyline: muted dashed flat midline for unknown pitch,
        # solid Ai Indigo contour for known patterns.
        points_str = " ".join(f"{x:g},{y:g}" for x, y in coords)
        if is_unknown:
            parts.append(
                f'<polyline class="mora-contour-unknown" points="{points_str}" fill="none" '
                f'stroke="{palette.muted_text}" stroke-width="2" '
                f'stroke-dasharray="4 4" stroke-linecap="round" stroke-linejoin="round"/>'
            )
        else:
            parts.append(
                f'<polyline points="{points_str}" fill="none" '
                f'stroke="{palette.line}" stroke-width="2.5" '
                f'stroke-linecap="round" stroke-linejoin="round"/>'
            )

        # Highlight downstep drop segment and crisp ┐ hook in Shu Vermilion.
        for idx, step in enumerate(steps):
            if step.is_downstep:
                x1, y1 = coords[idx]
                if idx + 1 < len(coords):
                    x2, y2 = coords[idx + 1]
                    parts.append(
                        f'<line class="mora-downstep" '
                        f'x1="{x1:g}" y1="{y1:g}" x2="{x2:g}" y2="{y2:g}" '
                        f'stroke="{palette.downstep}" stroke-width="2.5" '
                        f'stroke-linecap="round"/>'
                    )
                hook_x = x1 + NODE_RADIUS + 2
                hook_y = y1 - 11
                parts.append(
                    f'<path class="mora-downstep-hook" '
                    f'd="M {hook_x:g} {hook_y:g} h 7 v 9" '
                    f'fill="none" stroke="{palette.downstep}" stroke-width="2" '
                    f'stroke-linecap="round" stroke-linejoin="round"/>'
                )

        # Nodes and mora labels
        for idx, step in enumerate(steps):
            cx, cy = coords[idx]
            label = _xml_escape(step.mora)
            if step.is_particle:
                parts.append(
                    f'<circle class="mora-node mora-node-particle" '
                    f'cx="{cx:g}" cy="{cy:g}" r="{NODE_RADIUS}" '
                    f'fill="{palette.particle_fill}" '
                    f'stroke="{palette.particle_stroke}" stroke-width="1.75" '
                    f'stroke-dasharray="2.5 2"/>'
                )
                label_fill = palette.muted_text
            elif is_unknown:
                parts.append(
                    f'<circle class="mora-node mora-node-unknown" '
                    f'cx="{cx:g}" cy="{cy:g}" r="{NODE_RADIUS}" '
                    f'fill="{palette.surface}" '
                    f'stroke="{palette.muted_text}" stroke-width="1.75"/>'
                )
                label_fill = palette.muted_text
            else:
                parts.append(
                    f'<circle class="mora-node" '
                    f'cx="{cx:g}" cy="{cy:g}" r="{NODE_RADIUS}" '
                    f'fill="{palette.node}"/>'
                )
                label_fill = palette.text

            parts.append(
                f'<text x="{cx:g}" y="{LABEL_Y}" text-anchor="middle" '
                f'font-size="16" fill="{label_fill}">{label}</text>'
            )

    parts.append("</svg>")
    return "".join(parts)
