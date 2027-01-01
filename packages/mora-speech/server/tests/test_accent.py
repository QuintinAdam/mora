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
    d = load_accent_dictionary(tmp_path / "does_not_exist.tsv")
    assert d.loaded is False
    assert d.entry_count == 0
    assert d.warning_count == 1
