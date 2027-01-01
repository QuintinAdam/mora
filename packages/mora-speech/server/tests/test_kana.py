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


def test_segment_morae_prevents_chaining_and_excludes_small_ka_ke():
    assert segment_morae("きゃぁ") == ["きゃ", "ぁ"]
    assert segment_morae("ぁぃ") == ["ぁ", "ぃ"]
    assert segment_morae("aゃ") == ["a", "ゃ"]
    assert segment_morae("一ヶ月") == ["一", "ヶ", "月"]
    assert segment_morae("かゕゖヵヶ") == ["か", "ゕ", "ゖ", "ヵ", "ヶ"]


def test_nfd_combining_marks_normalized_to_nfc():
    assert to_hiragana("カ\u3099") == "が"
    assert to_katakana("か\u3099") == "ガ"
    assert segment_morae("か\u3099っこう") == ["が", "っ", "こ", "う"]
    assert segment_morae("は\u309aーてぃー") == ["ぱ", "ー", "てぃ", "ー"]
