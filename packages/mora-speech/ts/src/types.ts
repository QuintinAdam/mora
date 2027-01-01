// SPDX-License-Identifier: MIT

export type NlpEngine = "sudachi" | "ginza" | "pyopenjtalk" | "mock";
export type TtsEngine = "mock" | "voicevox" | "aivisspeech";
export type PitchPattern = "heiban" | "atamadaka" | "nakadaka" | "odaka" | "unknown";
export type PitchLevel = "H" | "L";
export type SvgTheme = "light" | "dark" | "monochrome";

export interface HealthResponse {
  status: "ok" | "degraded";
  version: string;
  nlp_engines: {
    default: string;
    available: string[];
  };
  accent_dict: {
    loaded: boolean;
    path: string | null;
    entry_count: number;
    warning_count: number;
  };
  tts: {
    default_engine: string;
    available_engines: string[];
    cache_dir: string | null;
    cache_entries: number;
    ffmpeg_available: boolean;
  };
}

export interface TokenizeOptions {
  engine?: NlpEngine | null;
  includeRubyHtml?: boolean;
}

export interface Token {
  surface: string;
  lemma: string;
  reading: string;
  pos: string[];
  is_oov: boolean;
  bunsetsu_index: number | null;
}

export interface FuriganaSpan {
  surface: string;
  reading: string;
  is_kanji: boolean;
}

export interface TokenizeResponse {
  text: string;
  engine: string;
  tokens: Token[];
  furigana: FuriganaSpan[];
  ruby_html: string | null;
}

export interface PitchContourOptions {
  reading: string;
  surface?: string | null;
  accent?: number | null;
  particle?: string;
  theme?: SvgTheme;
}

export interface PitchStep {
  mora: string;
  level: PitchLevel;
  is_particle: boolean;
  is_downstep: boolean;
}

export interface PitchContourResponse {
  surface: string | null;
  reading: string;
  morae: string[];
  mora_count: number;
  accent: number | null;
  alts: number[];
  pattern: PitchPattern;
  source: "override" | "dictionary" | "none";
  particle: string;
  steps: PitchStep[];
  svg: string;
}

export interface TtsOptions {
  engine?: TtsEngine | null;
  speaker?: number | string | null;
  pitchAccent?: number | null;
  normalize?: boolean;
}

export interface TtsAudioResult {
  bytes: Uint8Array;
  cacheStatus: "hit" | "miss" | null;
  contentType: string | null;
  engine: string | null;
  cacheKey: string | null;
}

export interface MoraSpeechClientOptions {
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}
