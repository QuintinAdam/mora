# SPDX-License-Identifier: MIT
"""Tests for pitch-accent classification and BRAND_GUIDE-compliant SVG output."""

import xml.etree.ElementTree as ET

import pytest

from mora_speech.pitch_svg import (
    HIGH_Y,
    LOW_Y,
    MORA_WIDTH,
    PADDING_X,
    build_pitch_steps,
    classify_pattern,
    render_pitch_svg,
)


def test_classify_all_four_patterns():
    assert classify_pattern(0, 4) == "heiban"
    assert classify_pattern(1, 2) == "atamadaka"
    assert classify_pattern(2, 3) == "nakadaka"
    assert classify_pattern(3, 3) == "odaka"
    assert classify_pattern(None, 3) == "unknown"
    assert classify_pattern(5, 3) == "unknown"


def test_steps_match_japanese_accent_contours():
    _, pat, steps = build_pitch_steps("さくら", accent=0, particle="が")
    assert pat == "heiban"
    assert [(s.mora, s.level, s.is_particle, s.is_downstep) for s in steps] == [
        ("さ", "L", False, False),
        ("く", "H", False, False),
        ("ら", "H", False, False),
        ("が", "H", True, False),
    ]

    _, pat, steps = build_pitch_steps("はし", accent=1, particle="が")
    assert pat == "atamadaka"
    assert [(s.mora, s.level, s.is_downstep) for s in steps] == [
        ("は", "H", True),
        ("し", "L", False),
        ("が", "L", False),
    ]

    _, pat, steps = build_pitch_steps("たまご", accent=2, particle="が")
    assert pat == "nakadaka"
    assert [(s.mora, s.level, s.is_downstep) for s in steps] == [
        ("た", "L", False),
        ("ま", "H", True),
        ("ご", "L", False),
        ("が", "L", False),
    ]

    _, pat, steps = build_pitch_steps("おとこ", accent=3, particle="が")
    assert pat == "odaka"
    assert [(s.mora, s.level, s.is_particle, s.is_downstep) for s in steps] == [
        ("お", "L", False, False),
        ("と", "H", False, False),
        ("こ", "H", False, True),
        ("が", "L", True, False),
    ]


@pytest.mark.parametrize(
    ("theme", "node_color", "downstep_color"),
    [
        ("light", "#24406A", "#C83E2B"),
        ("dark", "#4A74B4", "#E05A47"),
        ("monochrome", "#1A1917", "#1A1917"),
    ],
)
def test_svg_themes_geometry_and_xml_validity(theme, node_color, downstep_color):
    _, pattern, steps = build_pitch_steps("はし", accent=1, particle="が")
    svg = render_pitch_svg(
        reading="はし",
        steps=steps,
        pattern=pattern,
        accent=1,
        surface="箸",
        theme=theme,
    )
    root = ET.fromstring(svg)
    ns = "{http://www.w3.org/2000/svg}"

    assert root.attrib["role"] == "img"
    assert root.attrib["width"] == str(PADDING_X * 2 + MORA_WIDTH * 3)
    assert root.attrib["data-theme"] == theme
    assert root.attrib["data-pattern"] == "atamadaka"

    title = root.find(f"{ns}title")
    desc = root.find(f"{ns}desc")
    assert title is not None and "はし (箸)" in title.text
    assert desc is not None and "downstep after mora 1" in desc.text
    assert root.attrib["aria-labelledby"] == f"{title.attrib['id']} {desc.attrib['id']}"

    circles = root.findall(f"{ns}circle")
    assert len(circles) == 3
    assert circles[0].attrib["cy"] == str(HIGH_Y)
    assert circles[0].attrib["r"] == "5"
    assert circles[0].attrib["fill"] == node_color
    assert circles[1].attrib["cy"] == str(LOW_Y)
    assert circles[2].attrib["stroke-dasharray"] == "2.5 2"

    downstep_lines = [
        el for el in root.findall(f"{ns}line") if el.attrib.get("class") == "mora-downstep"
    ]
    assert len(downstep_lines) == 1
    assert downstep_lines[0].attrib["stroke"] == downstep_color

    downstep_hooks = [
        el for el in root.findall(f"{ns}path") if el.attrib.get("class") == "mora-downstep-hook"
    ]
    assert len(downstep_hooks) == 1
    assert downstep_hooks[0].attrib["stroke"] == downstep_color


def test_svg_escapes_xml_special_characters():
    _, pattern, steps = build_pitch_steps("はし", accent=1, particle="")
    svg = render_pitch_svg(
        reading="はし",
        steps=steps,
        pattern=pattern,
        accent=1,
        surface='<script>"&\'</script>',
        theme="light",
    )
    assert "<script>" not in svg
    assert "&quot;" in svg
    assert "&apos;" in svg
    root = ET.fromstring(svg)
    ns = "{http://www.w3.org/2000/svg}"
    assert '<script>"&\'</script>' in root.find(f"{ns}title").text


def test_svg_empty_reading_single_mora_and_unknown_pattern():
    morae_empty, pat_empty, steps_empty = build_pitch_steps("", accent=None, particle="が")
    assert morae_empty == []
    assert pat_empty == "unknown"
    assert steps_empty == []
    svg_empty = render_pitch_svg("", steps_empty, pat_empty, None)
    assert ET.fromstring(svg_empty).attrib["data-pattern"] == "unknown"

    morae_over, pat_over, steps_over = build_pitch_steps("はし", accent=5, particle="が")
    assert morae_over == ["は", "し"]
    assert pat_over == "unknown"
    svg_unknown = render_pitch_svg("はし", steps_over, pat_over, 5, theme="light")
    root_unknown = ET.fromstring(svg_unknown)
    ns = "{http://www.w3.org/2000/svg}"
    polylines = root_unknown.findall(f"{ns}polyline")
    assert len(polylines) == 1
    assert polylines[0].attrib["class"] == "mora-contour-unknown"
    assert polylines[0].attrib["stroke-dasharray"] == "4 4"
    # Distinct from solid heiban rendering.
    _, pat_hei, steps_hei = build_pitch_steps("はし", accent=0, particle="が")
    svg_hei = render_pitch_svg("はし", steps_hei, pat_hei, 0, theme="light")
    assert polylines[0].attrib["points"] != ET.fromstring(svg_hei).find(f"{ns}polyline").attrib[
        "points"
    ]

    _, pat_single_hei, steps_single_hei = build_pitch_steps("え", accent=0, particle="が")
    assert pat_single_hei == "heiban"
    assert [(s.mora, s.level, s.is_downstep) for s in steps_single_hei] == [
        ("え", "L", False),
        ("が", "H", False),
    ]

    _, pat_single_atama, steps_single_atama = build_pitch_steps("え", accent=1, particle="が")
    assert pat_single_atama == "atamadaka"
    assert [(s.mora, s.level, s.is_downstep) for s in steps_single_atama] == [
        ("え", "H", True),
        ("が", "L", False),
    ]
