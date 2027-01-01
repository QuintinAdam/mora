# `@mora-jp/speech` (TypeScript Client SDK)

Zero-dependency TypeScript/JavaScript client SDK (native `fetch`, ESM + CJS + `.d.ts`) for the [`mora-speech`](../server/README.md) HTTP API.

Part of the [Mora Suite](https://github.com/QuintinAdam/mora).

## Installation

> **Pre-publish note:** `@mora-jp/speech` is currently pre-1.0 and may not yet be published to npm. Until release, build locally from `packages/mora-speech/ts` (`pnpm install --frozen-lockfile && pnpm build`).

```bash
npm install @mora-jp/speech
# or
pnpm add @mora-jp/speech
```

## Quick Usage

```ts
import {
  MoraSpeechClient,
  MoraSpeechServiceUnavailableError,
} from "@mora-jp/speech";

const client = new MoraSpeechClient({
  baseUrl: "http://localhost:8000",
  timeoutMs: 30_000,
});

// Health & active engines
const health = await client.health();

// Tokenize with furigana spans and optional <ruby> HTML
const tok = await client.tokenize("箸で食べる", {
  engine: "sudachi",
  includeRubyHtml: true,
});

// Pitch-accent contour & accessible inline SVG
const pitch = await client.pitchContour({
  surface: "箸",
  reading: "はし",
  accent: 1,
  particle: "が",
  theme: "dark",
});
console.log(pitch.pattern, pitch.svg);

// Synthesize cached WAV audio
try {
  const audio = await client.tts("おはよう", {
    engine: "mock",
    pitchAccent: 0,
    normalize: false,
  });
  console.log(audio.cacheStatus, audio.engine, audio.bytes.byteLength);
} catch (err) {
  if (err instanceof MoraSpeechServiceUnavailableError) {
    console.warn("Optional TTS backend is not running:", err.message);
  }
}
```

## Typed Errors

- `MoraSpeechError` (base class)
- `MoraSpeechConnectionError`
- `MoraSpeechApiError`
- `MoraSpeechNotFoundError` (`404`)
- `MoraSpeechValidationError` (`422`)
- `MoraSpeechServiceUnavailableError` (`503`)

## Development & Tests

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
```

## License

MIT — see the repository `LICENSE` file.
