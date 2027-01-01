# SPDX-License-Identifier: MIT
"""Clean-room mora segmentation and hiragana/katakana conversion utilities."""

from __future__ import annotations

import unicodedata

_KATA_START = 0x30A1  # ァ
_KATA_END = 0x30F6  # ヶ
_HIRA_START = 0x3041  # ぁ
_HIRA_END = 0x3096  # ゖ
_KANA_OFFSET = _KATA_START - _HIRA_START

# Small kana that attach to the preceding base kana to form a single mora.
# っ / ッ (sokuon) are excluded because they are standalone morae, and
# ゕ / ゖ / ヵ / ヶ are excluded because they act as independent small-ka/ke
# counters or morphemes (e.g. 一ヶ月) rather than palatal/vowel attachments.
SMALL_ATTACHING_KANA = frozenset("ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ")

# Kana treated as standalone morae (never attach to previous character).
STANDALONE_SPECIAL_KANA = frozenset("っッんンー")


def _is_kana(ch: str) -> bool:
    code = ord(ch)
    return (_HIRA_START <= code <= _HIRA_END) or (_KATA_START <= code <= _KATA_END)


def to_hiragana(text: str) -> str:
    """Convert katakana (ァ–ヶ) to hiragana, preserving ー and non-kana characters."""
    normalized = unicodedata.normalize("NFC", text)
    out: list[str] = []
    for ch in normalized:
        code = ord(ch)
        if _KATA_START <= code <= _KATA_END:
            out.append(chr(code - _KANA_OFFSET))
        else:
            out.append(ch)
    return "".join(out)


def to_katakana(text: str) -> str:
    """Convert hiragana (ぁ–ゖ) to katakana, preserving ー and non-kana characters."""
    normalized = unicodedata.normalize("NFC", text)
    out: list[str] = []
    for ch in normalized:
        code = ord(ch)
        if _HIRA_START <= code <= _HIRA_END:
            out.append(chr(code + _KANA_OFFSET))
        else:
            out.append(ch)
    return "".join(out)


def segment_morae(text: str) -> list[str]:
    """Segment Japanese kana text into rhythmic morae.

    Normalizes NFD combining marks (e.g. decomposed dakuten/handakuten) to NFC,
    then attaches small combining kana (ゃ, ゅ, ょ, ぁ, ぃ, ぅ, ぇ, ぉ, ゎ) to a
    single preceding non-small, non-special base kana while keeping sokuon (っ),
    hatsuon (ん), and chouon (ー) as standalone morae. Whitespace is skipped.

    Non-kana characters (kanji, ASCII, punctuation) are intentionally retained
    as standalone entries to preserve alignment with mixed-script furigana text.
    """
    normalized = unicodedata.normalize("NFC", text)
    morae: list[str] = []
    for ch in normalized:
        if ch.isspace():
            continue
        if (
            ch in SMALL_ATTACHING_KANA
            and morae
            and len(morae[-1]) == 1
            and _is_kana(morae[-1])
            and morae[-1] not in SMALL_ATTACHING_KANA
            and morae[-1] not in STANDALONE_SPECIAL_KANA
        ):
            morae[-1] = morae[-1] + ch
        else:
            morae.append(ch)
    return morae


def is_kanji(ch: str) -> bool:
    """Return True if the character is a CJK ideograph or iteration mark (々)."""
    if len(ch) != 1:
        return False
    code = ord(ch)
    return (0x4E00 <= code <= 0x9FFF) or (0x3400 <= code <= 0x4DBF) or ch == "々"


def contains_kanji(text: str) -> bool:
    """Return True if text contains at least one kanji character."""
    return any(is_kanji(ch) for ch in text)
