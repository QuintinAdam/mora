# `mora-speech` (Ruby Client SDK)

Zero-dependency Ruby client SDK (stdlib `Net::HTTP` + `JSON`, Ruby `>= 3.2`) for the [`mora-speech`](../server/README.md) HTTP API.

Part of the [Mora Suite](https://github.com/QuintinAdam/mora).

## Installation

> **Pre-publish note:** `mora-speech` is currently pre-1.0 and may not yet be published to RubyGems. Until release, install from a local build or git path pointing to `packages/mora-speech/ruby`.

Add to your `Gemfile`:

```ruby
gem "mora-speech"
```

Or install directly:

```bash
gem install mora-speech
```

## Quick Usage

```ruby
require "mora/speech"

client = Mora::Speech::Client.new(
  base_url: ENV.fetch("MORA_SPEECH_URL", "http://localhost:8000"),
  open_timeout: 5,
  read_timeout: 30
)

# Health & active engines
client.health

# Tokenize with furigana spans and optional <ruby> HTML
tok = client.tokenize("箸で食べる", engine: "sudachi", include_ruby_html: true)
tok["furigana"]  # => [{ "surface" => "箸", "reading" => "はし", "is_kanji" => true }, ...]
tok["ruby_html"] # => "<ruby>箸<rt>はし</rt></ruby>..."

# Pitch-accent contour & accessible inline SVG
pitch = client.pitch_contour(reading: "はし", surface: "箸", accent: 1, particle: "が", theme: "light")
pitch["pattern"] # => "atamadaka"
pitch["svg"]     # => "<svg role=\"img\" ...>...</svg>"

# Synthesize cached WAV audio
audio = client.tts("おはよう", engine: "mock", pitch_accent: 0, normalize: false)
audio.cache_status # => "miss" | "hit"
audio.content_type # => "audio/wav"
audio.engine       # => "mock"
audio.cache_key    # => SHA-256 hex digest
File.binwrite("ohayou.wav", audio.bytes)
```

## Error Hierarchy

All HTTP and transport failures raise typed errors under `Mora::Speech`:

- `Mora::Speech::ConnectionError` — network/timeout errors reaching the sidecar
- `Mora::Speech::NotFoundError` — HTTP `404`
- `Mora::Speech::ValidationError` — HTTP `422`
- `Mora::Speech::ServiceUnavailableError` — HTTP `503` (e.g., optional engine not installed)
- `Mora::Speech::APIError` — other non-2xx or invalid JSON responses

## Tests & Build

```bash
ruby -Ilib:test test/client_test.rb
gem build mora-speech.gemspec
```

## License

MIT — see the repository `LICENSE` file.
