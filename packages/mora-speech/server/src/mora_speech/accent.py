# SPDX-License-Identifier: MIT
"""Pluggable Bring-Your-Own (BYO) pitch-accent dictionary loader.

Strict clean-room policy: no licensed corpora (such as kanjium_accents.txt or
JMdict) are bundled in this package. Users opt in by setting
``MORA_ACCENT_DICT_PATH`` to their own UTF-8 TSV or CSV file.
"""

from __future__ import annotations

import csv
import logging
from dataclasses import dataclass, field
from pathlib import Path

from mora_speech.kana import to_hiragana

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class AccentEntry:
    """A resolved pitch-accent nucleus record."""

    reading: str
    accent: int
    alts: tuple[int, ...] = ()
    surface: str | None = None


@dataclass(frozen=True, slots=True)
class AccentWarning:
    """Structured warning emitted when skipping a malformed dictionary line."""

    line_number: int
    raw_line: str
    reason: str


@dataclass(slots=True)
class AccentDictionary:
    """In-memory index over a BYO TSV/CSV pitch-accent dictionary."""

    path: str | None = None
    loaded: bool = False
    by_surface_reading: dict[tuple[str, str], AccentEntry] = field(default_factory=dict)
    by_reading: dict[str, AccentEntry] = field(default_factory=dict)
    warnings: list[AccentWarning] = field(default_factory=list)

    @property
    def entry_count(self) -> int:
        """Total number of indexed entries (surface+reading and reading-only)."""
        return len(self.by_surface_reading) + len(self.by_reading)

    @property
    def warning_count(self) -> int:
        return len(self.warnings)

    def lookup(self, reading: str, surface: str | None = None) -> AccentEntry | None:
        """Look up an accent nucleus by (surface, reading), falling back to reading."""
        norm_reading = to_hiragana(reading.strip())
        if not norm_reading:
            return None
        if surface:
            norm_surface = surface.strip()
            if (norm_surface, norm_reading) in self.by_surface_reading:
                return self.by_surface_reading[(norm_surface, norm_reading)]
        return self.by_reading.get(norm_reading)

    def status(self) -> dict[str, object]:
        """Serialize summary stats for ``GET /health``."""
        return {
            "loaded": self.loaded,
            "path": self.path,
            "entry_count": self.entry_count,
            "warning_count": self.warning_count,
        }


def _parse_nuclei(raw: str) -> tuple[int, tuple[int, ...]] | None:
    """Parse primary and alternate nuclei from a string like ``'1'`` or ``'1,0'``."""
    parts = [part.strip() for part in raw.split(",") if part.strip()]
    if not parts:
        return None
    values: list[int] = []
    for part in parts:
        if not part.isdigit():
            return None
        values.append(int(part))
    primary = values[0]
    seen: set[int] = {primary}
    alts: list[int] = []
    for val in values[1:]:
        if val not in seen:
            seen.add(val)
            alts.append(val)
    return primary, tuple(alts)


def _detect_delimiter(path: Path, sample_lines: list[str]) -> str:
    """Pick tab or comma delimiter from file extension or content sniffing."""
    suffix = path.suffix.lower()
    if suffix == ".csv":
        return ","
    if suffix in {".tsv", ".txt"}:
        return "\t"
    for line in sample_lines:
        if "\t" in line:
            return "\t"
        if "," in line:
            return ","
    return "\t"


def load_accent_dictionary(path_str: str | Path | None) -> AccentDictionary:
    """Load a BYO 2-column or 3-column TSV/CSV accent dictionary.

    Supported row shapes:
    - 2-col: ``reading<delim>accent_list`` (e.g. ``はし\\t1`` or ``はし\\t1,0``)
    - 3-col: ``surface<delim>reading<delim>accent_list`` (e.g. ``箸\\tはし\\t1``)

    Lines starting with ``#`` and blank lines are ignored. Malformed lines are
    skipped gracefully and recorded in ``dictionary.warnings``.
    """
    if not path_str:
        return AccentDictionary()

    path = Path(path_str)
    if not path.exists() or not path.is_file():
        warning = AccentWarning(
            line_number=0,
            raw_line="",
            reason=f"Accent dictionary file not found: {path}",
        )
        logger.warning(warning.reason)
        return AccentDictionary(path=str(path), loaded=False, warnings=[warning])

    raw_text = path.read_text(encoding="utf-8")
    lines = raw_text.splitlines()
    sample_lines = [ln for ln in lines if ln.strip() and not ln.lstrip().startswith("#")][:5]
    delimiter = _detect_delimiter(path, sample_lines)

    dictionary = AccentDictionary(path=str(path), loaded=True)

    for line_number, raw_line in enumerate(lines, start=1):
        stripped = raw_line.strip()
        if not stripped or stripped.startswith("#"):
            continue

        row = next(csv.reader([raw_line], delimiter=delimiter))
        row = [cell.strip() for cell in row]

        if len(row) == 2:
            raw_reading, raw_accent = row
            surface: str | None = None
        elif len(row) == 3:
            surface, raw_reading, raw_accent = row
            if not surface:
                surface = None
        else:
            warning = AccentWarning(
                line_number=line_number,
                raw_line=raw_line,
                reason=f"Expected 2 or 3 columns, found {len(row)}",
            )
            dictionary.warnings.append(warning)
            logger.warning("Skipping accent dict line %d: %s", line_number, warning.reason)
            continue

        norm_reading = to_hiragana(raw_reading)
        if not norm_reading:
            warning = AccentWarning(
                line_number=line_number,
                raw_line=raw_line,
                reason="Empty reading field",
            )
            dictionary.warnings.append(warning)
            logger.warning("Skipping accent dict line %d: %s", line_number, warning.reason)
            continue

        parsed = _parse_nuclei(raw_accent)
        if parsed is None:
            warning = AccentWarning(
                line_number=line_number,
                raw_line=raw_line,
                reason=f"Invalid accent nucleus value: {raw_accent!r}",
            )
            dictionary.warnings.append(warning)
            logger.warning("Skipping accent dict line %d: %s", line_number, warning.reason)
            continue

        primary, alts = parsed
        entry = AccentEntry(reading=norm_reading, accent=primary, alts=alts, surface=surface)
        if surface is not None:
            dictionary.by_surface_reading[(surface, norm_reading)] = entry
        else:
            dictionary.by_reading[norm_reading] = entry

    return dictionary
