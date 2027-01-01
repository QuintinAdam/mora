# SPDX-License-Identifier: MIT
"""Morphological tokenization and character-aligned furigana span builder.

Supports:
- ``sudachi``: SudachiPy + sudachidict-core (optional extra ``[sudachi]``)
- ``ginza``: spaCy + ja-ginza bunsetsu grouping hook (optional extra ``[ginza]``)
- ``pyopenjtalk``: pyopenjtalk-plus frontend hook (optional extra ``[openjtalk]``)
- ``mock``: deterministic zero-download tokenizer for CI and quickstart
"""

from __future__ import annotations

import html
import importlib.util
import re
import threading
from dataclasses import dataclass

from mora_speech.kana import contains_kanji, is_kanji, to_hiragana

SUPPORTED_ENGINES = ("sudachi", "ginza", "pyopenjtalk", "mock")


class EngineUnavailableError(RuntimeError):
    """Raised when a requested NLP engine is not installed or fails to initialize."""


@dataclass(frozen=True, slots=True)
class TokenRecord:
    surface: str
    lemma: str
    reading: str
    pos: list[str]
    is_oov: bool = False
    bunsetsu_index: int | None = None


@dataclass(frozen=True, slots=True)
class FuriganaSpan:
    surface: str
    reading: str
    is_kanji: bool


def available_nlp_engines() -> list[str]:
    """Report installed NLP engines; ``mock`` is always available."""
    engines: list[str] = ["mock"]
    if (
        importlib.util.find_spec("sudachipy") is not None
        and importlib.util.find_spec("sudachidict_core") is not None
    ):
        engines.append("sudachi")
    if (
        importlib.util.find_spec("spacy") is not None
        and importlib.util.find_spec("ja_ginza") is not None
    ):
        engines.append("ginza")
    if importlib.util.find_spec("pyopenjtalk") is not None:
        engines.append("pyopenjtalk")
    return engines


def default_nlp_engine(preferred: str | None = None) -> str:
    """Resolve the active default NLP engine."""
    available = available_nlp_engines()
    if preferred and preferred in available:
        return preferred
    if "sudachi" in available:
        return "sudachi"
    return "mock"


def _split_kanji_runs(surface: str) -> list[tuple[str, bool]]:
    """Split surface text into contiguous (segment, is_kanji) runs."""
    if not surface:
        return []
    runs: list[tuple[str, bool]] = []
    cur_chars: list[str] = [surface[0]]
    cur_kanji = is_kanji(surface[0])
    for ch in surface[1:]:
        ch_kanji = is_kanji(ch)
        if ch_kanji == cur_kanji:
            cur_chars.append(ch)
        else:
            runs.append(("".join(cur_chars), cur_kanji))
            cur_chars = [ch]
            cur_kanji = ch_kanji
    runs.append(("".join(cur_chars), cur_kanji))
    return runs


def _align_runs(runs: list[tuple[str, bool]], norm_reading: str) -> list[FuriganaSpan] | None:
    """Attempt regex alignment of kanji runs against a hiragana reading."""
    pattern_parts: list[str] = ["^"]
    for segment, seg_is_kanji in runs:
        if seg_is_kanji:
            pattern_parts.append("(.+?)")
        else:
            pattern_parts.append(re.escape(to_hiragana(segment)))
    pattern_parts.append("$")

    match = re.match("".join(pattern_parts), norm_reading)
    if match is None:
        return None

    spans: list[FuriganaSpan] = []
    group_idx = 1
    for segment, seg_is_kanji in runs:
        if seg_is_kanji:
            spans.append(
                FuriganaSpan(surface=segment, reading=match.group(group_idx), is_kanji=True)
            )
            group_idx += 1
        else:
            spans.append(
                FuriganaSpan(surface=segment, reading=to_hiragana(segment), is_kanji=False)
            )
    return spans


def _is_kana_or_chouon(ch: str) -> bool:
    code = ord(ch)
    return (0x3041 <= code <= 0x3096) or (0x30A1 <= code <= 0x30F6) or ch == "ー"


def align_furigana(surface: str, reading: str) -> list[FuriganaSpan]:
    """Align a token's reading to its kanji segments for clean ruby rendering.

    Leading and trailing non-kanji characters (punctuation, brackets, emoji)
    remain outside ``<ruby>`` even when omitted from ``reading``.

    Examples:
    - ``("日本語", "にほんご")`` -> ``[FuriganaSpan("日本語", "にほんご", True)]``
    - ``("食べる", "たべる")`` -> ``[("食", "た", True), ("べる", "べる", False)]``
    - ``("🎉食べる✨", "たべる")`` ->
      ``[("🎉", "🎉", False), ("食", "た", True), ("べる", "べる", False), ("✨", "✨", False)]``
    - ``("を", "を")`` -> ``[("を", "を", False)]``
    """
    norm_reading = to_hiragana(reading.strip())
    if not surface:
        return []
    if not contains_kanji(surface):
        return [FuriganaSpan(surface=surface, reading=norm_reading or surface, is_kanji=False)]

    runs = _split_kanji_runs(surface)
    if len(runs) == 1:
        return [FuriganaSpan(surface=surface, reading=norm_reading, is_kanji=True)]

    aligned = _align_runs(runs, norm_reading)
    if aligned is not None:
        return aligned

    # Strip outer symbols/punctuation/emoji (non-kanji, non-kana) first so
    # okurigana like べる in "🎉食べる✨" still aligns against "たべる".
    p_end = 0
    while (
        p_end < len(surface)
        and not is_kanji(surface[p_end])
        and not _is_kana_or_chouon(surface[p_end])
    ):
        p_end += 1
    s_start = len(surface)
    while (
        s_start > p_end
        and not is_kanji(surface[s_start - 1])
        and not _is_kana_or_chouon(surface[s_start - 1])
    ):
        s_start -= 1

    prefix = surface[:p_end]
    core = surface[p_end:s_start]
    suffix = surface[s_start:]

    prefix_spans = (
        [FuriganaSpan(surface=prefix, reading=to_hiragana(prefix), is_kanji=False)]
        if prefix
        else []
    )
    suffix_spans = (
        [FuriganaSpan(surface=suffix, reading=to_hiragana(suffix), is_kanji=False)]
        if suffix
        else []
    )

    core_runs = _split_kanji_runs(core)
    if len(core_runs) == 1:
        core_span = FuriganaSpan(surface=core, reading=norm_reading, is_kanji=True)
        return prefix_spans + [core_span] + suffix_spans

    core_aligned = _align_runs(core_runs, norm_reading)
    if core_aligned is not None:
        return prefix_spans + core_aligned + suffix_spans

    # Final fallback: peel leading/trailing non-kanji runs so surrounding kana
    # or non-kanji never end up inside <ruby>.
    start = 0
    while start < len(core_runs) and not core_runs[start][1]:
        start += 1
    end = len(core_runs)
    while end > start and not core_runs[end - 1][1]:
        end -= 1

    inner_prefix = [
        FuriganaSpan(surface=seg, reading=to_hiragana(seg), is_kanji=False)
        for seg, _ in core_runs[:start]
    ]
    inner_suffix = [
        FuriganaSpan(surface=seg, reading=to_hiragana(seg), is_kanji=False)
        for seg, _ in core_runs[end:]
    ]
    middle_surface = "".join(seg for seg, _ in core_runs[start:end])
    middle_spans = [FuriganaSpan(surface=middle_surface, reading=norm_reading, is_kanji=True)]

    return prefix_spans + inner_prefix + middle_spans + inner_suffix + suffix_spans


def render_ruby_html(spans: list[FuriganaSpan]) -> str:
    """Render furigana spans as properly HTML-escaped ``<ruby>`` markup."""
    parts: list[str] = []
    for span in spans:
        esc_surface = html.escape(span.surface, quote=True)
        if span.is_kanji and span.reading:
            esc_reading = html.escape(span.reading, quote=True)
            parts.append(f"<ruby>{esc_surface}<rt>{esc_reading}</rt></ruby>")
        else:
            parts.append(esc_surface)
    return "".join(parts)


# Tiny deterministic reading table strictly for the CI mock tokenizer.
_MOCK_KNOWN_WORDS: dict[str, tuple[str, str, list[str]]] = {
    "日本語": ("日本語", "にほんご", ["名詞", "普通名詞", "一般"]),
    "日本": ("日本", "にほん", ["名詞", "固有名詞", "地名"]),
    "勉強": ("勉強", "べんきょう", ["名詞", "普通名詞", "サ変可能"]),
    "食べ": ("食べる", "たべ", ["動詞", "一般"]),
    "食べる": ("食べる", "たべる", ["動詞", "一般"]),
    "学校": ("学校", "がっこう", ["名詞", "普通名詞", "一般"]),
    "手紙": ("手紙", "てがみ", ["名詞", "普通名詞", "一般"]),
    "電車": ("電車", "でんしゃ", ["名詞", "普通名詞", "一般"]),
    "桜": ("桜", "さくら", ["名詞", "普通名詞", "一般"]),
    "箸": ("箸", "はし", ["名詞", "普通名詞", "一般"]),
    "橋": ("橋", "はし", ["名詞", "普通名詞", "一般"]),
    "雨": ("雨", "あめ", ["名詞", "普通名詞", "一般"]),
    "犬": ("犬", "いぬ", ["名詞", "普通名詞", "一般"]),
    "猫": ("猫", "ねこ", ["名詞", "普通名詞", "一般"]),
    "山": ("山", "やま", ["名詞", "普通名詞", "一般"]),
    "川": ("川", "かわ", ["名詞", "普通名詞", "一般"]),
    "空": ("空", "そら", ["名詞", "普通名詞", "一般"]),
    "水": ("水", "みず", ["名詞", "普通名詞", "一般"]),
    "卵": ("卵", "たまご", ["名詞", "普通名詞", "一般"]),
    "男": ("男", "おとこ", ["名詞", "普通名詞", "一般"]),
    "私": ("私", "わたし", ["代名詞"]),
    "今日": ("今日", "きょう", ["名詞", "普通名詞", "副詞可能"]),
    "明日": ("明日", "あした", ["名詞", "普通名詞", "副詞可能"]),
    "します": ("する", "します", ["動詞", "非自立可能"]),
    "しています": ("する", "しています", ["動詞", "非自立可能"]),
    "です": ("です", "です", ["助動詞"]),
    "ます": ("ます", "ます", ["助動詞"]),
    "こんにちは": ("こんにちは", "こんにちは", ["感動詞"]),
    "こんばんは": ("こんばんは", "こんばんは", ["感動詞"]),
    "おはよう": ("おはよう", "おはよう", ["感動詞"]),
    "ありがとう": ("ありがとう", "ありがとう", ["感動詞"]),
    "すみません": ("すみません", "すみません", ["感動詞"]),
    "さようなら": ("さようなら", "さようなら", ["感動詞"]),
}

_MOCK_KEYS = sorted(_MOCK_KNOWN_WORDS.keys(), key=len, reverse=True)
_MOCK_PARTICLES = frozenset("はがをにでへとものや")


def _tokenize_mock(text: str) -> list[TokenRecord]:
    """Deterministic zero-download mock tokenizer for tests and CI."""
    tokens: list[TokenRecord] = []
    i = 0
    n = len(text)

    while i < n:
        ch = text[i]
        if ch.isspace():
            i += 1
            continue

        matched_key: str | None = None
        for key in _MOCK_KEYS:
            if text.startswith(key, i):
                matched_key = key
                break

        if matched_key is not None:
            lemma, reading, pos = _MOCK_KNOWN_WORDS[matched_key]
            tokens.append(
                TokenRecord(
                    surface=matched_key,
                    lemma=lemma,
                    reading=reading,
                    pos=list(pos),
                    is_oov=False,
                )
            )
            i += len(matched_key)
            continue

        if ch in _MOCK_PARTICLES:
            tokens.append(
                TokenRecord(
                    surface=ch,
                    lemma=ch,
                    reading=ch,
                    pos=["助詞"],
                    is_oov=False,
                )
            )
            i += 1
            continue

        if is_kanji(ch):
            j = i + 1
            while j < n and is_kanji(text[j]):
                j += 1
            seg = text[i:j]
            tokens.append(
                TokenRecord(
                    surface=seg,
                    lemma=seg,
                    reading=seg,
                    pos=["名詞", "未知語"],
                    is_oov=True,
                )
            )
            i = j
            continue

        # Group contiguous non-space, non-kanji, non-particle chars.
        j = i + 1
        while j < n and not text[j].isspace() and not is_kanji(text[j]):
            if text[j] in _MOCK_PARTICLES:
                break
            if any(text.startswith(k, j) for k in _MOCK_KEYS):
                break
            j += 1
        seg = text[i:j]
        tokens.append(
            TokenRecord(
                surface=seg,
                lemma=seg,
                reading=to_hiragana(seg),
                pos=["その他"],
                is_oov=False,
            )
        )
        i = j

    return tokens


class _SudachiHolder:
    _lock = threading.Lock()
    tokenizer = None
    split_mode = None

    @classmethod
    def get(cls):
        if cls.tokenizer is None:
            with cls._lock:
                if cls.tokenizer is None:
                    from sudachipy import Dictionary, Tokenizer

                    cls.tokenizer = Dictionary().create()
                    cls.split_mode = Tokenizer.SplitMode.C
        return cls.tokenizer, cls.split_mode


class _GinzaHolder:
    _lock = threading.Lock()
    nlp = None

    @classmethod
    def get(cls):
        if cls.nlp is None:
            with cls._lock:
                if cls.nlp is None:
                    import spacy

                    cls.nlp = spacy.load("ja_ginza")
        return cls.nlp


def _tokenize_sudachi(text: str) -> list[TokenRecord]:
    try:
        tokenizer, split_mode = _SudachiHolder.get()
        morphemes = tokenizer.tokenize(text, split_mode)
    except Exception as exc:
        raise EngineUnavailableError(f"Sudachi engine is unavailable: {exc}") from exc

    tokens: list[TokenRecord] = []
    for m in morphemes:
        pos = [p for p in m.part_of_speech() if p and p != "*"]
        reading = to_hiragana(m.reading_form() or m.surface())
        tokens.append(
            TokenRecord(
                surface=m.surface(),
                lemma=m.dictionary_form(),
                reading=reading,
                pos=pos,
                is_oov=bool(m.is_oov()),
            )
        )
    return tokens


def _tokenize_ginza(text: str) -> list[TokenRecord]:
    try:
        nlp = _GinzaHolder.get()
        doc = nlp(text)
    except Exception as exc:
        raise EngineUnavailableError(f"GiNZA engine is unavailable: {exc}") from exc

    bunsetsu_map: dict[int, int] = {}
    if doc.has_annotation("SENT_START"):
        try:
            from ginza import bunsetsu_spans

            for b_idx, span in enumerate(bunsetsu_spans(doc)):
                for tok in span:
                    bunsetsu_map[tok.i] = b_idx
        except ImportError:
            pass

    tokens: list[TokenRecord] = []
    for tok in doc:
        reading_raw = tok.morph.get("Reading")
        reading = to_hiragana(reading_raw[0]) if reading_raw else to_hiragana(tok.text)
        pos = [p for p in (tok.pos_, tok.tag_) if p]
        tokens.append(
            TokenRecord(
                surface=tok.text,
                lemma=tok.lemma_ or tok.text,
                reading=reading,
                pos=pos,
                is_oov=bool(tok.is_oov),
                bunsetsu_index=bunsetsu_map.get(tok.i),
            )
        )
    return tokens


def _tokenize_pyopenjtalk(text: str) -> list[TokenRecord]:
    try:
        import pyopenjtalk

        nodes = pyopenjtalk.run_frontend(text)
    except Exception as exc:
        raise EngineUnavailableError(f"pyopenjtalk engine is unavailable: {exc}") from exc
    tokens: list[TokenRecord] = []
    for node in nodes:
        surface = node.get("string", "")
        pos = [
            node.get(k, "")
            for k in ("pos", "pos_group1", "pos_group2", "pos_group3")
            if node.get(k) and node.get(k) != "*"
        ]
        reading_raw = node.get("read") or node.get("pron") or surface
        tokens.append(
            TokenRecord(
                surface=surface,
                lemma=node.get("orig") or surface,
                reading=to_hiragana(reading_raw),
                pos=pos,
                is_oov=False,
            )
        )
    return tokens


def tokenize_text(
    text: str,
    engine: str | None = None,
    include_ruby_html: bool = True,
) -> tuple[str, list[TokenRecord], list[FuriganaSpan], str | None]:
    """Tokenize Japanese text and build character-aligned furigana spans."""
    selected = engine or default_nlp_engine()
    if selected not in SUPPORTED_ENGINES:
        raise EngineUnavailableError(f"Unsupported NLP engine: {selected}")

    if selected == "sudachi":
        tokens = _tokenize_sudachi(text)
    elif selected == "ginza":
        tokens = _tokenize_ginza(text)
    elif selected == "pyopenjtalk":
        tokens = _tokenize_pyopenjtalk(text)
    else:
        tokens = _tokenize_mock(text)

    furigana: list[FuriganaSpan] = []
    for tok in tokens:
        furigana.extend(align_furigana(tok.surface, tok.reading))

    ruby_html = render_ruby_html(furigana) if include_ruby_html else None
    return selected, tokens, furigana, ruby_html
