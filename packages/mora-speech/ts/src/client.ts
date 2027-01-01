// SPDX-License-Identifier: MIT

import {
  MoraSpeechApiError,
  MoraSpeechConnectionError,
  MoraSpeechNotFoundError,
  MoraSpeechServiceUnavailableError,
  MoraSpeechValidationError,
} from "./errors.js";
import type {
  HealthResponse,
  MoraSpeechClientOptions,
  PitchContourOptions,
  PitchContourResponse,
  TokenizeOptions,
  TokenizeResponse,
  TtsAudioResult,
  TtsOptions,
} from "./types.js";

export const DEFAULT_BASE_URL = "http://localhost:8000";

export class MoraSpeechClient {
  readonly baseUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly timeoutMs: number | undefined;

  constructor(options: MoraSpeechClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = options.timeoutMs;
  }

  async health(): Promise<HealthResponse> {
    const response = await this.request("/health", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    return (await response.json()) as HealthResponse;
  }

  async tokenize(text: string, options: TokenizeOptions = {}): Promise<TokenizeResponse> {
    const body: Record<string, unknown> = {
      text,
      include_ruby_html: options.includeRubyHtml ?? true,
    };
    if (options.engine !== undefined && options.engine !== null) {
      body.engine = options.engine;
    }

    const response = await this.request("/v1/tokenize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    return (await response.json()) as TokenizeResponse;
  }

  async pitchContour(options: PitchContourOptions): Promise<PitchContourResponse> {
    const body: Record<string, unknown> = {
      reading: options.reading,
      particle: options.particle ?? "が",
      theme: options.theme ?? "light",
    };
    if (options.surface !== undefined && options.surface !== null) {
      body.surface = options.surface;
    }
    if (options.accent !== undefined && options.accent !== null) {
      body.accent = options.accent;
    }

    const response = await this.request("/v1/pitch/contour", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    return (await response.json()) as PitchContourResponse;
  }

  async tts(text: string, options: TtsOptions = {}): Promise<TtsAudioResult> {
    const body: Record<string, unknown> = {
      text,
      normalize: options.normalize ?? false,
    };
    if (options.engine !== undefined && options.engine !== null) {
      body.engine = options.engine;
    }
    if (options.speaker !== undefined && options.speaker !== null) {
      body.speaker = options.speaker;
    }
    if (options.pitchAccent !== undefined && options.pitchAccent !== null) {
      body.pitch_accent = options.pitchAccent;
    }

    const response = await this.request("/v1/tts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "audio/wav, application/json",
      },
      body: JSON.stringify(body),
    });

    const buffer = await response.arrayBuffer();
    const cacheHeader = response.headers.get("x-mora-cache");
    const cacheStatus = cacheHeader === "hit" || cacheHeader === "miss" ? cacheHeader : null;

    return {
      bytes: new Uint8Array(buffer),
      cacheStatus,
      contentType: response.headers.get("content-type"),
      engine: response.headers.get("x-mora-engine"),
      cacheKey: response.headers.get("x-mora-cache-key"),
    };
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    const url = `${this.baseUrl}${path}`;
    const hasTimeout =
      this.timeoutMs !== undefined && Number.isFinite(this.timeoutMs) && this.timeoutMs > 0;
    const controller = hasTimeout ? new AbortController() : undefined;
    const timeoutId =
      hasTimeout && controller !== undefined
        ? setTimeout(() => controller.abort(), this.timeoutMs)
        : undefined;
    const requestInit: RequestInit =
      controller !== undefined ? { ...init, signal: controller.signal } : init;

    let response: Response;
    try {
      response = await this.fetchImpl(url, requestInit);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : String(cause);
      const isTimeout =
        controller?.signal.aborted === true ||
        (cause instanceof Error && cause.name === "AbortError");
      const detail =
        isTimeout && hasTimeout
          ? `Request to mora-speech at ${url} timed out after ${this.timeoutMs}ms`
          : `Failed to reach mora-speech at ${url}: ${msg}`;
      throw new MoraSpeechConnectionError(detail, { cause });
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
    }

    if (response.ok) {
      return response;
    }

    const rawBody = await response.text();
    let detail = rawBody;
    let code: string | null = null;
    try {
      const parsed = JSON.parse(rawBody) as { detail?: unknown; code?: unknown };
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.detail === "string") {
          detail = parsed.detail;
        }
        if (typeof parsed.code === "string") {
          code = parsed.code;
        }
      }
    } catch {
      // Leave raw response text as detail.
    }

    const message = `mora-speech HTTP ${response.status}: ${detail}`;
    if (response.status === 404) {
      throw new MoraSpeechNotFoundError(message, response.status, code, rawBody);
    }
    if (response.status === 422) {
      throw new MoraSpeechValidationError(message, response.status, code, rawBody);
    }
    if (response.status === 503) {
      throw new MoraSpeechServiceUnavailableError(message, response.status, code, rawBody);
    }
    throw new MoraSpeechApiError(message, response.status, code, rawBody);
  }
}
