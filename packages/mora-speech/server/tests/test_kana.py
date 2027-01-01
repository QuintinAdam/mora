# SPDX-License-Identifier: MIT
"""Unit tests for clean-room mora segmentation and kana conversion."""

from mora_speech.kana import contains_kanji, segment_morae, to_hiragana, to_katakana


def test_hira_kata_roundtrip():
    assert to_hiragana("ニホンゴ") == "にほんご"
    assert to_hiragana("コーヒー") == "こーひー"
    assert to_katakana("にほんご") == "ニホンゴ"
    assert to_katakana("こーひー") == "コーヒー"
    assert to_hiragana("東京2027") == "東京2027"


def test_segment_morae_handles_yoon_sokuon_hatsuon_chouon():
    assert segment_morae("きょう") == ["きょ", "う"]
    assert segment_morae("でんしゃ") == ["で", "ん", "しゃ"]
    assert segment_morae("がっこう") == ["が", "っ", "こ", "う"]
    assert segment_morae("コーヒー") == ["コ", "ー", "ヒ", "ー"]
    assert segment_morae("パーティー") == ["パ", "ー", "ティ", "ー"]
    assert segment_morae("ふぁいる") == ["ふぁ", "い", "る"]
    assert segment_morae("はし") == ["は", "し"]


def test_contains_kanji():
    assert contains_kanji("日本語") is True
    assert contains_kanji("食べる") is True
    assert contains_kanji("時々") is True
    assert contains_kanji("にほんご") is False
    assert contains_kanji("カタカナ") is False
