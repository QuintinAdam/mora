// SPDX-License-Identifier: MIT

export const HIRAGANA_START = 0x3041; // ぁ
export const HIRAGANA_END = 0x3096; // ゖ
export const KATAKANA_START = 0x30a1; // ァ
export const KATAKANA_END = 0x30f6; // ヶ
export const KATA_OFFSET = 0x60;
export const CHOUON = "ー";

export const SOKUON = new Set(["っ", "ッ"]);
export const HATSUON = new Set(["ん", "ン"]);
export const SPECIAL_DEPENDENT = new Set(["っ", "ッ", "ん", "ン", "ー"]);

export const SMALL_ATTACH = new Set([
  "ゃ", "ゅ", "ょ", "ぁ", "ぃ", "ぅ", "ぇ", "ぉ", "ゎ",
  "ャ", "ュ", "ョ", "ァ", "ィ", "ゥ", "ェ", "ォ", "ヮ",
]);

const DAKUTEN_BASE_HIRA: Record<string, string> = {
  か: "が", き: "ぎ", く: "ぐ", け: "げ", こ: "ご",
  さ: "ざ", し: "じ", す: "ず", せ: "ぜ", そ: "ぞ",
  た: "だ", ち: "ぢ", つ: "づ", て: "で", と: "ど",
  は: "ば", ひ: "び", ふ: "ぶ", へ: "べ", ほ: "ぼ",
  う: "ゔ",
};

const HANDAKUTEN_BASE_HIRA: Record<string, string> = {
  は: "ぱ", ひ: "ぴ", ふ: "ぷ", へ: "ぺ", ほ: "ぽ",
};

const BP_BASE_HIRA: Record<string, string> = {
  ば: "ぱ", び: "ぴ", ぶ: "ぷ", べ: "ぺ", ぼ: "ぽ",
};

function buildBidirectional(map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(map)) {
    out[k] = v;
    out[v] = k;
    const kk = String.fromCharCode(k.charCodeAt(0) + KATA_OFFSET);
    const kv = String.fromCharCode(v.charCodeAt(0) + KATA_OFFSET);
    out[kk] = kv;
    out[kv] = kk;
  }
  return out;
}

export const DAKUTEN_PAIRS = buildBidirectional(DAKUTEN_BASE_HIRA);
export const HANDAKUTEN_PAIRS = buildBidirectional(HANDAKUTEN_BASE_HIRA);
export const BP_PAIRS = buildBidirectional(BP_BASE_HIRA);

export const DAKUTEN_CHARS = new Set(
  Object.values(DAKUTEN_BASE_HIRA).flatMap((c) => [
    c,
    String.fromCharCode(c.charCodeAt(0) + KATA_OFFSET),
  ]),
);

export const HANDAKUTEN_CHARS = new Set(
  Object.values(HANDAKUTEN_BASE_HIRA).flatMap((c) => [
    c,
    String.fromCharCode(c.charCodeAt(0) + KATA_OFFSET),
  ]),
);

export type VowelKana = "あ" | "い" | "う" | "え" | "お";
export type ScriptKind = "hira" | "kata" | "mixed";

const VOWEL_ROWS: Record<VowelKana, string[]> = {
  あ: ["あ", "か", "が", "さ", "ざ", "た", "だ", "な", "は", "ば", "ぱ", "ま", "や", "ら", "わ", "ぁ", "ゃ", "ゎ", "ゕ"],
  い: ["い", "き", "ぎ", "し", "じ", "ち", "ぢ", "に", "ひ", "び", "ぴ", "み", "り", "ゐ", "ぃ"],
  う: ["う", "く", "ぐ", "す", "ず", "つ", "づ", "ぬ", "ふ", "ぶ", "ぷ", "む", "ゆ", "る", "ゔ", "ぅ", "ゅ"],
  え: ["え", "け", "げ", "せ", "ぜ", "て", "で", "ね", "へ", "べ", "ぺ", "め", "れ", "ゑ", "ぇ", "ゖ"],
  お: ["お", "こ", "ご", "そ", "ぞ", "と", "ど", "の", "ほ", "ぼ", "ぽ", "も", "よ", "ろ", "を", "ぉ", "ょ"],
};

export const VOWEL_BY_CHAR: Record<string, VowelKana> = {};
for (const [vowel, chars] of Object.entries(VOWEL_ROWS) as Array<[VowelKana, string[]]>) {
  for (const ch of chars) {
    VOWEL_BY_CHAR[ch] = vowel;
  }
}

export const CONSONANT_BY_CHAR: Record<string, string> = {
  あ: "", い: "", う: "", え: "", お: "",
  か: "k", き: "k", く: "k", け: "k", こ: "k",
  が: "g", ぎ: "g", ぐ: "g", げ: "g", ご: "g",
  さ: "s", し: "sh", す: "s", せ: "s", そ: "s",
  ざ: "z", じ: "j", ず: "z", ぜ: "z", ぞ: "z",
  た: "t", ち: "ch", つ: "ts", て: "t", と: "t",
  だ: "d", ぢ: "j", づ: "z", で: "d", ど: "d",
  な: "n", に: "n", ぬ: "n", ね: "n", の: "n",
  は: "h", ひ: "h", ふ: "f", へ: "h", ほ: "h",
  ば: "b", び: "b", ぶ: "b", べ: "b", ぼ: "b",
  ぱ: "p", ぴ: "p", ぷ: "p", ぺ: "p", ぽ: "p",
  ま: "m", み: "m", む: "m", め: "m", も: "m",
  や: "y", ゆ: "y", よ: "y",
  ら: "r", り: "r", る: "r", れ: "r", ろ: "r",
  わ: "w", ゐ: "", ゑ: "", を: "",
  ゔ: "v",
};

export const PARTICLE_READINGS: Record<string, string> = {
  は: "わ",
  へ: "え",
  を: "お",
};

export const LONG_VOWEL_FOLLOWERS: Record<VowelKana, string[]> = {
  あ: ["あ", "ー"],
  い: ["い", "ー"],
  う: ["う", "ー"],
  え: ["え", "い", "ー"],
  お: ["お", "う", "ー"],
};

const VISUAL_GROUPS_HIRA: string[][] = [
  ["ぬ", "め"],
  ["わ", "れ", "ね"],
  ["る", "ろ"],
  ["は", "ほ"],
  ["ま", "も"],
  ["あ", "お"],
  ["さ", "き"],
  ["さ", "ち"],
  ["い", "り"],
  ["う", "ら"],
  ["く", "へ"],
  ["た", "な"],
  ["し", "つ"],
  ["ん", "そ"],
  ["す", "む"],
  ["て", "と"],
  ["の", "め"],
  ["に", "た"],
  ["み", "よ"],
  ["や", "せ"],
];

const VISUAL_GROUPS_KATA: string[][] = [
  ["シ", "ツ"],
  ["ソ", "ン"],
  ["シ", "ソ"],
  ["ツ", "ン"],
  ["ク", "ワ"],
  ["ウ", "フ"],
  ["ク", "ケ"],
  ["ク", "タ"],
  ["ワ", "フ"],
  ["コ", "ユ"],
  ["チ", "テ"],
  ["マ", "ム"],
  ["ノ", "メ"],
  ["ラ", "フ"],
  ["ネ", "ホ"],
  ["ア", "マ"],
  ["カ", "ヤ"],
  ["ロ", "コ"],
  ["エ", "ユ"],
  ["ス", "ヌ"],
  ["レ", "ル"],
  ["ニ", "ミ"],
  ["ナ", "メ"],
  ["サ", "セ"],
  ["オ", "ホ"],
];

function buildSymmetricListMap(groups: string[][]): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const group of groups) {
    for (const a of group) {
      let list = map[a];
      if (!list) {
        list = [];
        map[a] = list;
      }
      for (const b of group) {
        if (a !== b && !list.includes(b)) {
          list.push(b);
        }
      }
    }
  }
  return map;
}

export const VISUAL_MAP_HIRA = buildSymmetricListMap(VISUAL_GROUPS_HIRA);
export const VISUAL_MAP_KATA = buildSymmetricListMap(VISUAL_GROUPS_KATA);

const PHONETIC_EXTRA_HIRA: string[][] = [
  ["じ", "ぢ"],
  ["ず", "づ"],
  ["じゃ", "ぢゃ"],
  ["じゅ", "ぢゅ"],
  ["じょ", "ぢょ"],
  ["お", "を"],
  ["は", "わ"],
  ["へ", "え"],
  ["ふ", "う"],
  ["し", "ち"],
  ["え", "い"],
  ["お", "う"],
];

const PHONETIC_EXTRA_KATA: string[][] = PHONETIC_EXTRA_HIRA.map((group) =>
  group.map((u) =>
    Array.from(u, (c) => String.fromCharCode(c.charCodeAt(0) + KATA_OFFSET)).join(""),
  ),
);

export const PHONETIC_EXTRA_MAP_HIRA = buildSymmetricListMap(PHONETIC_EXTRA_HIRA);
export const PHONETIC_EXTRA_MAP_KATA = buildSymmetricListMap(PHONETIC_EXTRA_KATA);

export const FALLBACK_HIRA = [
  "あ", "い", "う", "え", "お", "か", "き", "く", "け", "こ",
  "さ", "し", "す", "せ", "そ", "た", "ち", "つ", "て", "と",
  "な", "に", "ぬ", "ね", "の", "は", "ひ", "ふ", "へ", "ほ",
  "ま", "み", "む", "め", "も",
];
export const FALLBACK_KATA = FALLBACK_HIRA.map((c) =>
  String.fromCharCode(c.charCodeAt(0) + KATA_OFFSET),
);

export const SOKUON_FOLLOW_HIRA = new Set([
  "か", "き", "く", "け", "こ",
  "さ", "し", "す", "せ", "そ",
  "た", "ち", "つ", "て", "と",
  "ぱ", "ぴ", "ぷ", "ぺ", "ぽ",
]);
export const SOKUON_FOLLOW_KATA = new Set(
  Array.from(SOKUON_FOLLOW_HIRA, (c) => String.fromCharCode(c.charCodeAt(0) + KATA_OFFSET)),
);

export const GODAN_U_POS_PATTERNS = ["v5u", "五段-ワア行", "五段・ワア行", "五段・ワ行"];
export const I_ADJ_POS_PATTERNS = ["adj-i", "adj-ix", "形容詞"];

export function isHiraganaChar(ch: string): boolean {
  if (ch.length !== 1) return false;
  const cp = ch.charCodeAt(0);
  return cp >= HIRAGANA_START && cp <= HIRAGANA_END;
}

export function isKatakanaChar(ch: string): boolean {
  if (ch.length !== 1) return false;
  const cp = ch.charCodeAt(0);
  return cp >= KATAKANA_START && cp <= KATAKANA_END;
}

export function isKanaChar(ch: string): boolean {
  return isHiraganaChar(ch) || isKatakanaChar(ch) || ch === CHOUON;
}

export function toHiragana(text: string): string {
  let out = "";
  for (const ch of text) {
    out += isKatakanaChar(ch)
      ? String.fromCharCode(ch.charCodeAt(0) - KATA_OFFSET)
      : ch;
  }
  return out;
}

export function toKatakana(text: string): string {
  let out = "";
  for (const ch of text) {
    out += isHiraganaChar(ch)
      ? String.fromCharCode(ch.charCodeAt(0) + KATA_OFFSET)
      : ch;
  }
  return out;
}

export function segmentUnits(text: string): string[] {
  const result: string[] = [];
  for (const ch of text) {
    if (!isKanaChar(ch)) continue;
    const last = result[result.length - 1];
    if (
      SMALL_ATTACH.has(ch) &&
      last !== undefined &&
      last.length === 1 &&
      !SPECIAL_DEPENDENT.has(last) &&
      !SMALL_ATTACH.has(last)
    ) {
      result[result.length - 1] = `${last}${ch}`;
    } else {
      result.push(ch);
    }
  }
  return result;
}

export function scriptOf(text: string): ScriptKind {
  let hira = 0;
  let kata = 0;
  for (const ch of text) {
    if (isHiraganaChar(ch)) hira += 1;
    else if (isKatakanaChar(ch)) kata += 1;
  }
  if (hira > 0 && kata > 0) return "mixed";
  if (kata > 0) return "kata";
  return "hira";
}

export function vowelOf(unit: string): VowelKana | null {
  if (!unit) return null;
  const h = toHiragana(unit);
  if (SPECIAL_DEPENDENT.has(h)) return null;
  if (h.length >= 2) {
    const lastCh = h[h.length - 1];
    if (lastCh && VOWEL_BY_CHAR[lastCh]) {
      return VOWEL_BY_CHAR[lastCh];
    }
  }
  const first = h[0];
  return first ? (VOWEL_BY_CHAR[first] ?? null) : null;
}

export function consonantOf(unit: string): string | null {
  const h = toHiragana(unit);
  if (!h || SPECIAL_DEPENDENT.has(h)) return null;
  const first = h[0];
  if (!first) return null;
  return CONSONANT_BY_CHAR[first] ?? null;
}

function mapUnitLead(unit: string, pairTable: Record<string, string>): string | null {
  if (!unit) return null;
  const lead = unit[0];
  if (!lead) return null;
  const mapped = pairTable[lead];
  if (!mapped) return null;
  return `${mapped}${unit.slice(1)}`;
}

export function voicingPairUnit(unit: string): string | null {
  return mapUnitLead(unit, DAKUTEN_PAIRS);
}

export function handakutenPairUnit(unit: string): string | null {
  return mapUnitLead(unit, HANDAKUTEN_PAIRS);
}

export function bpPairUnit(unit: string): string | null {
  return mapUnitLead(unit, BP_PAIRS);
}

export function isVisualConfusable(a: string, b: string): boolean {
  if (!a || !b || a === b) return false;
  if (VISUAL_MAP_KATA[a]?.includes(b)) return true;
  if (VISUAL_MAP_HIRA[a]?.includes(b)) return true;
  const ha = toHiragana(a);
  const hb = toHiragana(b);
  return Boolean(VISUAL_MAP_HIRA[ha]?.includes(hb));
}
