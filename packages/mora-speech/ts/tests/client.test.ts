// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from "vitest";
import {
  MoraSpeechApiError,
  MoraSpeechClient,
  MoraSpeechConnectionError,
  MoraSpeechNotFoundError,
  MoraSpeechServiceUnavailableError,
  MoraSpeechValidationError,
} from "../src/index.js";

describe("MoraSpeechClient", () => {
  it("calls GET /health", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: "ok",
          version: "0.1.0",
          nlp_engines: { default: "mock", available: ["mock"] },
          accent_dict: { loaded: false, path: null, entry_count: 0, warning_count: 0 },
          tts: {
            default_engine: "mock",
            available_engines: ["mock", "voicevox", "aivisspeech"],
            cache_dir: null,
            cache_entries: 0,
            ffmpeg_available: false,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const client = new MoraSpeechClient({ baseUrl: "http://localhost:8000/", fetch: fetchMock });
    const result = await client.health();
    expect(result.status).toBe("ok");
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8000/health", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
  });

  it("calls POST /v1/tokenize with options", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          text: "日本語",
          engine: "mock",
          tokens: [],
          furigana: [{ surface: "日本語", reading: "にほんご", is_kanji: true }],
          ruby_html: "<ruby>日本語<rt>にほんご</rt></ruby>",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const client = new MoraSpeechClient({ fetch: fetchMock });
    const result = await client.tokenize("日本語", { engine: "mock", includeRubyHtml: true });
    expect(result.ruby_html).toBe("<ruby>日本語<rt>にほんご</rt></ruby>");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:8000/v1/tokenize");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      text: "日本語",
      engine: "mock",
      include_ruby_html: true,
    });
  });

  it("calls POST /v1/pitch/contour", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          surface: "箸",
          reading: "はし",
          morae: ["は", "し"],
          mora_count: 2,
          accent: 1,
          alts: [],
          pattern: "atamadaka",
          source: "override",
          particle: "が",
          steps: [],
          svg: '<svg role="img"></svg>',
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const client = new MoraSpeechClient({ fetch: fetchMock });
    const result = await client.pitchContour({
      reading: "はし",
      surface: "箸",
      accent: 1,
      particle: "が",
      theme: "dark",
    });
    expect(result.pattern).toBe("atamadaka");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      reading: "はし",
      surface: "箸",
      accent: 1,
      particle: "が",
      theme: "dark",
    });
  });

  it("calls POST /v1/tts and returns bytes + cache metadata", async () => {
    const fakeWav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x57, 0x41, 0x56, 0x45]);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(fakeWav, {
        status: 200,
        headers: {
          "Content-Type": "audio/wav",
          "X-Mora-Cache": "hit",
          "X-Mora-Engine": "mock",
          "X-Mora-Cache-Key": "deadbeef",
        },
      }),
    );

    const client = new MoraSpeechClient({ fetch: fetchMock });
    const audio = await client.tts("さくら", {
      engine: "mock",
      speaker: 1,
      pitchAccent: 0,
      normalize: true,
    });
    expect(audio.bytes).toEqual(fakeWav);
    expect(audio.cacheStatus).toBe("hit");
    expect(audio.contentType).toBe("audio/wav");
    expect(audio.engine).toBe("mock");
    expect(audio.cacheKey).toBe("deadbeef");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      text: "さくら",
      engine: "mock",
      speaker: 1,
      pitch_accent: 0,
      normalize: true,
    });
  });

  it("maps HTTP errors and network failures to typed error classes", async () => {
    const client422 = new MoraSpeechClient({
      fetch: vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "bad input", code: "validation_error" }), {
          status: 422,
        }),
      ),
    });
    await expect(client422.tokenize("")).rejects.toThrow(MoraSpeechValidationError);

    const client404 = new MoraSpeechClient({
      fetch: vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "missing", code: "not_found" }), { status: 404 }),
      ),
    });
    await expect(client404.pitchContour({ reading: "x" })).rejects.toThrow(MoraSpeechNotFoundError);

    const client503 = new MoraSpeechClient({
      fetch: vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "offline", code: "tts_unavailable" }), {
          status: 503,
        }),
      ),
    });
    await expect(client503.tts("あ")).rejects.toThrow(MoraSpeechServiceUnavailableError);

    const clientNet = new MoraSpeechClient({
      fetch: vi.fn().mockRejectedValue(new TypeError("fetch failed")),
    });
    await expect(clientNet.health()).rejects.toThrow(MoraSpeechConnectionError);

    const client500 = new MoraSpeechClient({
      fetch: vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ detail: "boom", code: "internal_error" }), { status: 500 }),
      ),
    });
    const err500 = await client500.health().catch((e: unknown) => e);
    expect(err500).toBeInstanceOf(MoraSpeechApiError);
    expect(err500).not.toBeInstanceOf(MoraSpeechServiceUnavailableError);
    expect((err500 as MoraSpeechApiError).status).toBe(500);

    const client502 = new MoraSpeechClient({
      fetch: vi.fn().mockResolvedValue(new Response("Bad Gateway", { status: 502 })),
    });
    const err502 = await client502.health().catch((e: unknown) => e);
    expect(err502).toBeInstanceOf(MoraSpeechApiError);
    expect((err502 as MoraSpeechApiError).message).toContain("Bad Gateway");
    expect((err502 as MoraSpeechApiError).code).toBeNull();
  });

  it("supports timeoutMs abort, base paths, includeRubyHtml: false, and invalid cache header", async () => {
    const clearSpy = vi.spyOn(globalThis, "clearTimeout");
    const timeoutFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    });

    const timeoutClient = new MoraSpeechClient({ timeoutMs: 25, fetch: timeoutFetch });
    await expect(timeoutClient.health()).rejects.toThrow(MoraSpeechConnectionError);
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();

    const baseFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const baseClient = new MoraSpeechClient({
      baseUrl: "http://localhost:8000/api/",
      fetch: baseFetch,
    });
    await baseClient.health();
    expect(baseFetch.mock.calls[0]?.[0]).toBe("http://localhost:8000/api/health");

    const tokFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          text: "雨",
          engine: "mock",
          tokens: [],
          furigana: [],
          ruby_html: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const tokClient = new MoraSpeechClient({ fetch: tokFetch });
    const tok = await tokClient.tokenize("雨", { includeRubyHtml: false });
    expect(tok.ruby_html).toBeNull();
    expect(JSON.parse(tokFetch.mock.calls[0]?.[1]?.body as string)).toEqual({
      text: "雨",
      include_ruby_html: false,
    });

    const ttsFetch = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { "Content-Type": "audio/wav", "X-Mora-Cache": "bypass" },
      }),
    );
    const ttsClient = new MoraSpeechClient({ fetch: ttsFetch });
    const audio = await ttsClient.tts("あ");
    expect(audio.cacheStatus).toBeNull();
  });
});
