// SPDX-License-Identifier: MIT

import { CHOUON, SPECIAL_DEPENDENT, isKanaChar, segmentUnits, toHiragana } from "./tables.js";

export type LongVowelMode = "kana" | "macron";

const BASE: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", ゐ: "i", ゑ: "e", を: "o",
  ゔ: "vu",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
  ゃ: "ya", ゅ: "yu", ょ: "yo", ゎ: "wa",
  ゕ: "ka", ゖ: "ke",
};

const DIGRAPHS: Record<string, string> = {
  // Standard yoon
  きゃ: "kya", きゅ: "kyu", きょ: "kyo",
  ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
  しゃ: "sha", しゅ: "shu", しょ: "sho",
  じゃ: "ja", じゅ: "ju", じょ: "jo",
  ちゃ: "cha", ちゅ: "chu", ちょ: "cho",
  ぢゃ: "ja", ぢゅ: "ju", ぢょ: "jo",
  にゃ: "nya", にゅ: "nyu", にょ: "nyo",
  ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
  びゃ: "bya", びゅ: "byu", びょ: "byo",
  ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
  みゃ: "mya", みゅ: "myu", みょ: "myo",
  りゃ: "rya", りゅ: "ryu", りょ: "ryo",
  // Modern loanword digraphs
  てぃ: "ti", てゅ: "tyu", てぇ: "te",
  でぃ: "di", でゅ: "dyu", でぇ: "de",
  しぇ: "she", じぇ: "je", ちぇ: "che",
  うぃ: "wi", うぇ: "we", うぉ: "wo", うぁ: "wa",
  ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo", ふゅ: "fyu", ふょ: "fyo",
  ゔぁ: "va", ゔぃ: "vi", ゔぇ: "ve", ゔぉ: "vo", ゔゅ: "vyu", ゔょ: "vyo",
  とぅ: "tu", どぅ: "du",
  つぁ: "tsa", つぃ: "tsi", つぇ: "tse", つぉ: "tso",
  くぁ: "kwa", くぃ: "kwi", くぇ: "kwe", くぉ: "kwo", くゎ: "kwa",
  ぐぁ: "gwa", ぐぃ: "gwi", ぐぇ: "gwe", ぐぉ: "gwo", ぐゎ: "gwa",
  すぃ: "si", ずぃ: "zi", いぇ: "ye",
};

const MACRONS: Record<string, string> = {
  a: "ā",
  i: "ī",
  u: "ū",
  e: "ē",
  o: "ō",
};

const VOWELS = new Set(["a", "i", "u", "e", "o"]);
const MACRON_CHARS = new Set(Object.values(MACRONS));

function unitRomaji(unit: string): string | null {
  const h = toHiragana(unit);
  if (!h || SPECIAL_DEPENDENT.has(h)) return null;
  if (DIGRAPHS[h] !== undefined) return DIGRAPHS[h];
  if (BASE[h] !== undefined) return BASE[h];
  return Array.from(h, (c) => BASE[c] ?? c).join("");
}

function transliterateRun(kanaText: string, mode: LongVowelMode): string {
  const units = segmentUnits(kanaText).map(toHiragana);
  let out = "";

  for (let i = 0; i < units.length; i += 1) {
    const unit = units[i]!;
    if (unit === "っ") {
      const nextUnit = units[i + 1];
      const nextR = nextUnit !== undefined ? unitRomaji(nextUnit) : null;
      if (nextR && nextR.startsWith("ch")) {
        out += "t";
      } else if (nextR && nextR.length > 0 && !VOWELS.has(nextR[0]!)) {
        out += nextR[0]!;
      }
    } else if (unit === "ん") {
      const nextUnit = units[i + 1];
      const nextR = nextUnit !== undefined ? unitRomaji(nextUnit) : null;
      if (nextR && nextR.length > 0 && (VOWELS.has(nextR[0]!) || nextR[0] === "y")) {
        out += "n'";
      } else {
        out += "n";
      }
    } else if (unit === CHOUON) {
      if (out.length === 0) {
        out += "-";
      } else if (mode === "macron") {
        const lastCh = out[out.length - 1]!;
        const mac = MACRONS[lastCh];
        if (mac !== undefined) {
          out = `${out.slice(0, -1)}${mac}`;
        } else if (!MACRON_CHARS.has(lastCh)) {
          out += "-";
        }
      } else {
        const lastCh = out[out.length - 1]!;
        if (VOWELS.has(lastCh) || MACRON_CHARS.has(lastCh)) {
          out += lastCh;
        } else {
          out += "-";
        }
      }
    } else {
      const r = unitRomaji(unit) ?? "";
      if (mode === "macron" && out.length > 0 && r.length === 1) {
        const prev = out[out.length - 1]!;
        if (
          (prev === "a" && r === "a") ||
          (prev === "u" && r === "u") ||
          (prev === "e" && r === "e") ||
          (prev === "o" && (r === "o" || r === "u"))
        ) {
          const mac = MACRONS[prev];
          if (mac !== undefined) {
            out = `${out.slice(0, -1)}${mac}`;
            continue;
          }
        }
      }
      out += r;
    }
  }

  return out;
}

export function transliterate(text: string, longVowels: LongVowelMode = "kana"): string {
  if (longVowels !== "kana" && longVowels !== "macron") {
    throw new RangeError(`longVowels must be "kana" or "macron" (got ${String(longVowels)})`);
  }

  let out = "";
  let kanaBuf = "";
  for (const ch of text) {
    if (isKanaChar(ch)) {
      kanaBuf += ch;
    } else {
      if (kanaBuf.length > 0) {
        out += transliterateRun(kanaBuf, longVowels);
        kanaBuf = "";
      }
      out += ch;
    }
  }
  if (kanaBuf.length > 0) {
    out += transliterateRun(kanaBuf, longVowels);
  }
  return out;
}
