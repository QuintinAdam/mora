# `mora-kana` (Ruby)

Zero-dependency Ruby gem (`Mora::Kana`, Ruby `>= 3.2`) for Japanese mora segmentation, Modified Hepburn romaji, learner kana diffing, and deterministic confusable distractors.

Part of the [Mora Suite](https://github.com/QuintinAdam/mora) and verified against **326** shared vectors in `spec/kana_cases.yaml`.

> **Pre-publish note:** This package (`0.1.0`) is not yet published to RubyGems; install from a local build (`gem build mora-kana.gemspec && gem install ./mora-kana-0.1.0.gem`) or path dependency until the initial release.

## Installation

Add to your `Gemfile`:

```ruby
gem "mora-kana"
```

Or install directly:

```bash
gem install mora-kana
```

## Quick Usage

```ruby
require "mora/kana"

# Segmentation & mora count
Mora::Kana.units("パーティー")
# => ["パ", "ー", "ティ", "ー"]
Mora::Kana.mora_count("がっこう")
# => 4

# Script conversion & Modified Hepburn romaji
Mora::Kana.to_hiragana("コンピューター") # => "こんぴゅーたー"
Mora::Kana.to_katakana("さくら")         # => "サクラ"
Mora::Kana.script_of("コーヒー")         # => "kata"
Mora::Kana.romaji("とうきょう", long_vowels: :macron) # => "tōkyō"

# Voicing, vowels, long vowels, chunks & full analysis
Mora::Kana.dakuten_pair("か")            # => "が"
Mora::Kana.handakuten_pair("は")         # => "ぱ"
Mora::Kana.vowel_of("きゃ")              # => "あ"
Mora::Kana.long_vowels("おおきい")        # => [1, 3]
Mora::Kana.chunks("がっこう", max_mora: 2) # => ["がっ", "こう"]
Mora::Kana.analyze("がっこう").to_h

# Weighted Needleman-Wunsch learner diff (returns an immutable Mora::Kana::DiffResult)
result = Mora::Kana.diff("がっこう", "かこう", particles: [], allow_long_vowel_variants: true)
result.match?          # => false
result.mora_error_rate # => 0.3875
result.counts_by_kind  # => { "voicing" => 1, "sokuon_dropped" => 1 }
result.to_h            # => structured Hash
result.to_html         # => accessible <span class="mora-diff">...</span> HTML

# HTML escaping helper used by DiffResult#to_html
Mora::Kana::Diff.escape_html("<script>") # => "&lt;script&gt;"

# Confusables (kinds: :visual, :voicing, :handakuten, :bp, :phonetic, :all) & deterministic distractors
Mora::Kana.confusables("シ", kind: :visual)
Mora::Kana.confusables("ば", kind: :bp) # => ["ぱ"]
Mora::Kana.distractors("はし", count: 3, seed: 42)
```

## Development & Tests

```bash
rake test
gem build mora-kana.gemspec
```

## License

MIT — see [`LICENSE`](./LICENSE).
