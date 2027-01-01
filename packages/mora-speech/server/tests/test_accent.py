# SPDX-License-Identifier: MIT
"""Tests for the pluggable BYO TSV/CSV pitch-accent dictionary loader."""

from pathlib import Path

from mora_speech.accent import load_accent_dictionary

FIXTURE_TSV = Path(__file__).parent / "fixtures" / "demo_accents.tsv"


def test_loads_demo_accents_tsv_fixture():
    d = load_accent_dictionary(FIXTURE_TSV)
    assert d.loaded is True
    assert d.entry_count == 18
    assert d.warning_count == 0

    chopsticks = d.lookup("はし", surface="箸")
    bridge = d.lookup("はし", surface="橋")
    assert chopsticks is not None and chopsticks.accent == 1
    assert bridge is not None and bridge.accent == 2

    train = d.lookup("でんしゃ", surface="電車")
    assert train is not None
    assert train.accent == 0
    assert train.alts == (1,)

    # Katakana reading input normalizes to hiragana on lookup.
    assert d.lookup("サクラ", surface="桜").accent == 0


def test_two_column_tsv_and_csv_and_malformed_lines(tmp_path: Path):
    tsv_path = tmp_path / "custom.tsv"
    tsv_path.write_text(
        "\n".join(
            [
                "# comment line",
                "",
                "はし\t1,0",
                "bad_single_column",
                "ねこ\tnotanumber",
                "\t2",
                "さくら\t0",
                "a\tb\tc\td",
            ]
        ),
        encoding="utf-8",
    )
    d_tsv = load_accent_dictionary(tsv_path)
    assert d_tsv.loaded is True
    assert d_tsv.entry_count == 2
    assert d_tsv.warning_count == 4
    entry = d_tsv.lookup("はし")
    assert entry is not None and entry.accent == 1 and entry.alts == (0,)

    csv_path = tmp_path / "custom.csv"
    csv_path.write_text(
        '# header comment\n箸,はし,"1,0"\nあめ,1\nbad,row,xyz\n',
        encoding="utf-8",
    )
    d_csv = load_accent_dictionary(csv_path)
    assert d_csv.loaded is True
    assert d_csv.entry_count == 2
    assert d_csv.warning_count == 1
    assert d_csv.lookup("はし", surface="箸").alts == (0,)
    assert d_csv.lookup("あめ").accent == 1


def test_missing_file_returns_unloaded_with_warning(tmp_path: Path):
    missing = tmp_path / "does_not_exist.tsv"
    d = load_accent_dictionary(missing)
    assert d.loaded is False
    assert d.entry_count == 0
    assert d.warning_count == 1
    status = d.status()
    assert status["path"] == "does_not_exist.tsv"
    assert str(tmp_path) not in status["path"]
    assert str(tmp_path) not in status["error"]


def test_utf8_bom_invalid_encoding_and_csv_error(tmp_path: Path):
    import csv

    bom_path = tmp_path / "bom.tsv"
    bom_path.write_bytes("\ufeffはし\t1\n".encode())
    d_bom = load_accent_dictionary(bom_path)
    assert d_bom.loaded is True
    assert d_bom.entry_count == 1
    assert d_bom.warning_count == 0
    assert d_bom.lookup("はし").accent == 1

    bad_utf8 = tmp_path / "bad_utf8.tsv"
    bad_utf8.write_bytes(b"\xff\xfe\x00\x01")
    d_bad = load_accent_dictionary(bad_utf8)
    assert d_bad.loaded is False
    assert d_bad.warning_count == 1
    assert "UnicodeDecodeError" in d_bad.status()["error"]
    assert str(tmp_path) not in d_bad.status()["error"]

    # Force csv.Error via field_size_limit so we exercise the csv.Error path directly.
    csv_err_path = tmp_path / "csv_err.tsv"
    csv_err_path.write_text("はし\t1\n", encoding="utf-8")
    prev_limit = csv.field_size_limit(1)
    try:
        d_csv_err = load_accent_dictionary(csv_err_path)
    finally:
        csv.field_size_limit(prev_limit)
    assert d_csv_err.loaded is False
    assert d_csv_err.warning_count == 1
    assert "Error" in d_csv_err.status()["error"]
    assert str(tmp_path) not in d_csv_err.status()["error"]


def test_tsv_quote_none_superscript_and_duplicates(tmp_path: Path):
    tsv_path = tmp_path / "edge.tsv"
    tsv_path.write_text(
        "\n".join(
            [
                'はし\t1',
                'はし\t2',
                '箸\tはし\t1',
                '箸\tはし\t0',
                '"unclosed\t0',
                'ねこ\t²',
                'いぬ\t２',
            ]
        ),
        encoding="utf-8",
    )
    d = load_accent_dictionary(tsv_path)
    assert d.loaded is True
    assert d.lookup("はし").accent == 2
    assert d.lookup("はし", surface="箸").accent == 0
    assert d.lookup('"unclosed').accent == 0
    assert d.lookup("ねこ") is None
    assert d.lookup("いぬ") is None
    # 2 duplicate warnings + 2 invalid nucleus warnings (² and fullwidth ２)
    assert d.warning_count == 4
