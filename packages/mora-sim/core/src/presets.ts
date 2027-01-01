// SPDX-License-Identifier: MIT
import type { Curriculum } from "./types.js";

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export const PRESET_CURRICULA: readonly Curriculum[] = deepFreeze([
  {
    id: "kana-spiral",
    name: "Kana Real-Word Spiral",
    description:
      "Hiragana and Katakana introduced through high-utility everyday words with voicing, sokuon, and loanword unlocks.",
    domain: "Japanese Script",
    secondsPerNew: 16,
    secondsPerReview: 5.5,
    defaultUnlockAccuracy: 0.85,
    defaultUnlockCoverage: 0.85,
    stages: [
      {
        id: "hira-vowels",
        name: "1. Hiragana Vowels & K-Row",
        cardCount: 25,
        difficulty: 0.8,
        description: "Core vowels (あいうえお) and かきくけこ real-word anchors.",
      },
      {
        id: "hira-core",
        name: "2. Hiragana S/T/N/H Rows",
        cardCount: 35,
        requires: ["hira-vowels"],
        difficulty: 0.9,
        description: "Core syllabary rows paired with short everyday nouns.",
      },
      {
        id: "hira-tail",
        name: "3. Hiragana M/Y/R/W & N",
        cardCount: 30,
        requires: ["hira-core"],
        difficulty: 0.95,
        description: "Completes basic 46 hiragana plus visual lookalikes (ぬ/め, わ/れ/ね).",
      },
      {
        id: "hira-diacritics",
        name: "4. Dakuten & Handakuten",
        cardCount: 30,
        requires: ["hira-tail"],
        difficulty: 1.05,
        description: "Voiced and semi-voiced pairs (か↔が, は↔ば↔ぱ) in minimal pairs.",
      },
      {
        id: "hira-combos",
        name: "5. Yoon, Sokuon & Long Vowels",
        cardCount: 30,
        requires: ["hira-diacritics"],
        difficulty: 1.15,
        description: "Contracted syllables (きゃ/しょ), geminate っ, and intra-word long vowels.",
      },
      {
        id: "kata-core",
        name: "6. Katakana Core Syllabary",
        cardCount: 35,
        requires: ["hira-diacritics"],
        difficulty: 1.05,
        description: "Primary katakana rows emphasizing シ/ツ and ソ/ン contrasts.",
      },
      {
        id: "kata-diacritics",
        name: "7. Katakana Diacritics & Chouon",
        cardCount: 30,
        requires: ["kata-core"],
        difficulty: 1.1,
        description: "Voiced katakana and prolonged sound mark (ー) in loanwords.",
      },
      {
        id: "kata-extended",
        name: "8. Extended Loanword Combos",
        cardCount: 25,
        requires: ["hira-combos", "kata-diacritics"],
        difficulty: 1.2,
        description: "Modern foreign combinations (ティ, ディ, ファ, ウェ, ヴ).",
      },
    ],
  },
  {
    id: "core-2k-jp",
    name: "Core 2k Japanese Vocabulary",
    description:
      "Frequency-ranked 2,000-word Japanese vocabulary ramp segmented into 6 progressive acquisition bands.",
    domain: "Japanese Vocabulary",
    secondsPerNew: 22,
    secondsPerReview: 7.5,
    defaultUnlockAccuracy: 0.85,
    defaultUnlockCoverage: 0.8,
    stages: [
      {
        id: "band-1",
        name: "Band 1: Essential 1–250",
        cardCount: 250,
        difficulty: 0.85,
        description: "High-frequency pronouns, verbs, particles, and time words.",
      },
      {
        id: "band-2",
        name: "Band 2: Daily Core 251–550",
        cardCount: 300,
        requires: ["band-1"],
        difficulty: 0.95,
        description: "Everyday objects, travel, food, and classroom expressions.",
      },
      {
        id: "band-3",
        name: "Band 3: Conversational 551–900",
        cardCount: 350,
        requires: ["band-2"],
        difficulty: 1.0,
        description: "Common adjectives, adverbs, and social phrases.",
      },
      {
        id: "band-4",
        name: "Band 4: Intermediate 901–1,300",
        cardCount: 400,
        requires: ["band-3"],
        difficulty: 1.1,
        description: "Transitive/intransitive verb pairs and compound nouns.",
      },
      {
        id: "band-5",
        name: "Band 5: Reading Bridge 1,301–1,650",
        cardCount: 350,
        requires: ["band-4"],
        difficulty: 1.18,
        description: "News, workplace, and abstract conceptual vocabulary.",
      },
      {
        id: "band-6",
        name: "Band 6: Fluency Ramp 1,651–2,000",
        cardCount: 350,
        requires: ["band-5"],
        difficulty: 1.25,
        description: "Nuanced modifiers, formal register, and idiomatic expressions.",
      },
    ],
  },
  {
    id: "kanji-dag",
    name: "Kanji Prerequisite DAG",
    description:
      "Multi-branch dependency graph progressing from foundational radicals through core kanji into multi-kanji compounds.",
    domain: "Kanji & Morphology",
    secondsPerNew: 28,
    secondsPerReview: 8.5,
    defaultUnlockAccuracy: 0.86,
    defaultUnlockCoverage: 0.82,
    stages: [
      {
        id: "radicals-a",
        name: "1. Nature & Element Radicals",
        cardCount: 60,
        difficulty: 0.8,
        description: "Semantic primitives for water, fire, wood, earth, sun, and moon.",
      },
      {
        id: "radicals-b",
        name: "2. Human & Action Radicals",
        cardCount: 70,
        difficulty: 0.85,
        description: "High-frequency person, hand, mouth, heart, and movement radicals.",
      },
      {
        id: "kanji-n5",
        name: "3. Foundational Kanji (Tier 1)",
        cardCount: 100,
        requires: ["radicals-a", "radicals-b"],
        difficulty: 0.95,
        description: "High-frequency everyday characters built directly from core radicals.",
      },
      {
        id: "kanji-n4-nature",
        name: "4. Spatial & Time Kanji",
        cardCount: 100,
        requires: ["kanji-n5"],
        difficulty: 1.05,
        description: "Directional, calendrical, and environmental kanji.",
      },
      {
        id: "kanji-n4-action",
        name: "5. Verb & Society Kanji",
        cardCount: 110,
        requires: ["kanji-n5"],
        difficulty: 1.12,
        description: "Core action, social, and cognitive characters.",
      },
      {
        id: "compounds-core",
        name: "6. Two-Kanji Jukugo Core",
        cardCount: 120,
        requires: ["kanji-n4-nature", "kanji-n4-action"],
        difficulty: 1.2,
        description: "Frequent on'yomi compounds reinforcing sound/meaning pairs.",
      },
      {
        id: "compounds-applied",
        name: "7. Applied Reading Compounds",
        cardCount: 90,
        requires: ["compounds-core"],
        difficulty: 1.28,
        description: "Domain-spanning compounds and subtle rendaku readings.",
      },
    ],
  },
  {
    id: "medical-cert",
    name: "Medical / Certification Exam",
    description:
      "Generic high-volume professional exam template modeling foundational sciences unlocking clinical synthesis decks.",
    domain: "Certification / STEM",
    secondsPerNew: 25,
    secondsPerReview: 9.0,
    defaultUnlockAccuracy: 0.88,
    defaultUnlockCoverage: 0.85,
    stages: [
      {
        id: "foundations",
        name: "1. Core Terminology & Principles",
        cardCount: 220,
        difficulty: 0.9,
        description: "Baseline anatomy, physiology, and diagnostic vocabulary.",
      },
      {
        id: "systems-a",
        name: "2. Organ Systems Block A",
        cardCount: 260,
        requires: ["foundations"],
        difficulty: 1.08,
        description: "Cardiopulmonary, renal, and hematologic mechanisms.",
      },
      {
        id: "systems-b",
        name: "3. Organ Systems Block B",
        cardCount: 260,
        requires: ["foundations"],
        difficulty: 1.12,
        description: "Neurologic, endocrine, and gastrointestinal pathways.",
      },
      {
        id: "pharmacology",
        name: "4. Mechanisms & Therapeutics",
        cardCount: 240,
        requires: ["systems-a", "systems-b"],
        difficulty: 1.25,
        description: "Drug classes, indications, contraindications, and interactions.",
      },
      {
        id: "vignettes",
        name: "5. Integrated Case Vignettes",
        cardCount: 220,
        requires: ["pharmacology"],
        difficulty: 1.22,
        description: "Differential reasoning and exam-style multi-step synthesis.",
      },
    ],
  },
] as Curriculum[]);

export function listPresets(): readonly Curriculum[] {
  return PRESET_CURRICULA;
}

export function getPreset(id: string): Curriculum | undefined {
  return PRESET_CURRICULA.find((p) => p.id === id);
}

export function totalCardsInCurriculum(curriculum: Curriculum): number {
  return curriculum.stages.reduce((sum, s) => sum + s.cardCount, 0);
}
