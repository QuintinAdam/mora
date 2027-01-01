# `mora-kana` (Ruby)

Zero-dependency Ruby gem (`Mora::Kana`, Ruby `>= 3.2`) for Japanese mora segmentation, Modified Hepburn romaji, learner kana diffing, and deterministic confusable distractors.

Part of the [Mora Suite](https://github.com/QuintinAdam/mora) and verified against **308** shared vectors in `spec/kana_cases.yaml`.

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

# Weighted Needleman-Wunsch learner diff
result = Mora::Kana.diff("がっこう", "かこう", particles: [], allow_long_vowel_variants: true)
result.match?          # => false
result.mora_error_rate # => 0.5
result.counts_by_kind  # => { "voicing" => 1, "sokuon_dropped" => 1 }
result.to_h            # => structured Hash
result.to_html         # => accessible <span class="mora-diff-op ..."> HTML

# Confusables & deterministic distractors
Mora::Kana.confusables("シ", kind: :visual)
Mora::Kana.distractors("はし", count: 3, seed: 42)
```

## Development & Tests

```bash
rake test
gem build mora-kana.gemspec
```

## License

MIT — see the repository `LICENSE` file.
