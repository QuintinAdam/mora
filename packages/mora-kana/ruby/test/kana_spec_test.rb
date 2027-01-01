# SPDX-License-Identifier: MIT
# frozen_string_literal: true

require "minitest/autorun"
require "yaml"
require "mora-kana"

class MoraKanaSpecTest < Minitest::Test
  SPEC_PATH = File.expand_path("../../../../spec/kana_cases.yaml", __dir__)
  SPEC = YAML.safe_load_file(SPEC_PATH, permitted_classes: [], aliases: false)

  def test_vector_count_minimum
    total = %w[
      units mora_count to_hiragana to_katakana script_of romaji
      dakuten_pair handakuten_pair vowel_of long_vowels features
      chunks diff confusables distractors
    ].sum { |section| SPEC.fetch(section).length }

    assert_operator total, :>=, 220, "Expected at least 220 vectors, got #{total}"
  end

  def test_units
    SPEC.fetch("units").each do |tc|
      assert_equal tc["expected"], Mora::Kana.units(tc["input"]), "units(#{tc['input'].inspect})"
    end
  end

  def test_mora_count
    SPEC.fetch("mora_count").each do |tc|
      assert_equal tc["expected"], Mora::Kana.mora_count(tc["input"]), "mora_count(#{tc['input'].inspect})"
    end
  end

  def test_to_hiragana
    SPEC.fetch("to_hiragana").each do |tc|
      assert_equal tc["expected"], Mora::Kana.to_hiragana(tc["input"]), "to_hiragana(#{tc['input'].inspect})"
    end
  end

  def test_to_katakana
    SPEC.fetch("to_katakana").each do |tc|
      assert_equal tc["expected"], Mora::Kana.to_katakana(tc["input"]), "to_katakana(#{tc['input'].inspect})"
    end
  end

  def test_script_of
    SPEC.fetch("script_of").each do |tc|
      assert_equal tc["expected"], Mora::Kana.script_of(tc["input"]), "script_of(#{tc['input'].inspect})"
    end
  end

  def test_romaji
    SPEC.fetch("romaji").each do |tc|
      mode = tc["mode"].to_sym
      assert_equal tc["expected"], Mora::Kana.romaji(tc["input"], long_vowels: mode),
                   "romaji(#{tc['input'].inspect}, long_vowels: #{mode.inspect})"
    end
  end

  def test_dakuten_pair
    SPEC.fetch("dakuten_pair").each do |tc|
      actual = Mora::Kana.dakuten_pair(tc["input"])
      if tc["expected"].nil?
        assert_nil actual, "dakuten_pair(#{tc['input'].inspect})"
      else
        assert_equal tc["expected"], actual, "dakuten_pair(#{tc['input'].inspect})"
      end
    end
  end

  def test_handakuten_pair
    SPEC.fetch("handakuten_pair").each do |tc|
      actual = Mora::Kana.handakuten_pair(tc["input"])
      if tc["expected"].nil?
        assert_nil actual, "handakuten_pair(#{tc['input'].inspect})"
      else
        assert_equal tc["expected"], actual, "handakuten_pair(#{tc['input'].inspect})"
      end
    end
  end

  def test_vowel_of
    SPEC.fetch("vowel_of").each do |tc|
      actual = Mora::Kana.vowel_of(tc["input"])
      if tc["expected"].nil?
        assert_nil actual, "vowel_of(#{tc['input'].inspect})"
      else
        assert_equal tc["expected"], actual, "vowel_of(#{tc['input'].inspect})"
      end
    end
  end

  def test_long_vowels
    SPEC.fetch("long_vowels").each do |tc|
      actual = Mora::Kana.long_vowels(tc["input"], starts: tc["starts"] || [], pos: tc["pos"] || [])
      assert_equal tc["expected"], actual, "long_vowels(#{tc['input'].inspect}, starts: #{tc['starts']}, pos: #{tc['pos']})"
    end
  end

  def test_features
    SPEC.fetch("features").each do |tc|
      expected = tc["expected"].transform_keys(&:to_sym)
      assert_equal expected, Mora::Kana.features(tc["input"]), "features(#{tc['input'].inspect})"
    end
  end

  def test_chunks
    SPEC.fetch("chunks").each do |tc|
      actual = Mora::Kana.chunks(tc["input"], tc["max_mora"])
      assert_equal tc["expected"], actual, "chunks(#{tc['input'].inspect}, #{tc['max_mora']})"
      actual_kw = Mora::Kana.chunks(tc["input"], max_mora: tc["max_mora"])
      assert_equal tc["expected"], actual_kw, "chunks(#{tc['input'].inspect}, max_mora: #{tc['max_mora']})"
      actual.each do |chunk|
        refute_includes %w[っ ッ ん ン ー], chunk[0], "Chunk #{chunk.inspect} should not start with special mora"
      end
    end
  end

  def test_diff
    SPEC.fetch("diff").each do |tc|
      label = tc["name"]
      particles = tc.key?("particles") ? tc["particles"] : []
      allow_lv = tc.key?("allow_long_vowel_variants") ? tc["allow_long_vowel_variants"] : true

      res = Mora::Kana.diff(
        tc["expected_text"],
        tc["actual_text"],
        particles: particles,
        allow_long_vowel_variants: allow_lv
      )

      assert_equal tc["match"], res.match?, "#{label}: match?"
      assert_equal tc["mora_error_rate"], res.mora_error_rate, "#{label}: mora_error_rate"
      assert_equal tc["counts_by_kind"], res.counts_by_kind, "#{label}: counts_by_kind"
      assert_equal tc["ops"], res.ops.map { |o| o[:op] }, "#{label}: ops" if tc.key?("ops")
      if tc.key?("op_details")
        expected_details = tc["op_details"].map { |d| d.transform_keys(&:to_sym) }
        assert_equal expected_details, res.ops, "#{label}: op_details"
      end

      h = res.to_h
      assert_equal tc["match"], h[:match], "#{label}: to_h[:match]"
      assert_equal tc["counts_by_kind"], h[:counts_by_kind], "#{label}: to_h[:counts_by_kind]"

      html = res.to_html
      assert_includes html, '<span class="mora-diff">', "#{label}: html wrapper"
      if tc["html_contains"]
        tc["html_contains"].each do |substr|
          assert_includes html, substr, "#{label}: html should contain #{substr.inspect} (got #{html})"
        end
      end
    end
  end

  def test_confusables
    SPEC.fetch("confusables").each do |tc|
      kind = tc["kind"].to_sym
      actual = Mora::Kana.confusables(tc["unit"], kind: kind)
      if tc["exact"]
        assert_equal tc["exact"], actual, "confusables(#{tc['unit'].inspect}, kind: #{kind})"
      end
      if tc["includes"]
        tc["includes"].each do |item|
          assert_includes actual, item, "confusables(#{tc['unit'].inspect}, kind: #{kind}) should include #{item.inspect}"
        end
      end
    end
  end

  def test_distractors
    SPEC.fetch("distractors").each do |tc|
      d1 = Mora::Kana.distractors(tc["word"], count: tc["count"], seed: tc["seed"])
      d2 = Mora::Kana.distractors(tc["word"], count: tc["count"], seed: tc["seed"])
      assert_equal d1, d2, "distractors should be deterministic for #{tc['word'].inspect}"
      assert_equal tc["expected"], d1, "distractors expected parity for #{tc['word'].inspect}"
      if tc["word"].empty?
        assert_equal [], d1
      else
        assert_equal tc["count"], d1.length, "distractors count for #{tc['word'].inspect}"
        assert_equal d1.uniq, d1, "distractors should be unique for #{tc['word'].inspect}"
        refute_includes d1, tc["word"], "distractors should exclude target word #{tc['word'].inspect}"
      end
    end
  end

  def test_analyze
    a = Mora::Kana.analyze("がっこう")
    assert_equal "がっこう", a.text
    assert_equal %w[が っ こ う], a.units
    assert_equal 4, a.mora_count
    assert_equal "hira", a.script
    assert_equal "がっこう", a.hiragana
    assert_equal "ガッコウ", a.katakana
    assert_equal "gakkou", a.romaji
    assert_equal [3], a.long_vowels
    assert_equal %w[がっ こう], a.chunks
    assert a.features[:sokuon]
    assert a.features[:long]
    assert a.features[:dakuten]
    assert a.frozen?
    assert_equal a.to_h[:mora_count], 4
  end

  def test_escape_html
    escaped = Mora::Kana::Diff.escape_html(%(<script a="1" b='2'>&</script>))
    assert_equal "&lt;script a=&quot;1&quot; b=&#39;2&#39;&gt;&amp;&lt;/script&gt;", escaped

    res = Mora::Kana::DiffResult.new(
      expected: %(<a "1">),
      actual: %('b'&c),
      ops: [
        { op: "substitute", expected: %(<a "1">), actual: %('b'&c), kind: "x<y", cost: 1.0, expected_index: 0, actual_index: 0 }
      ],
      mora_error_rate: 1.0,
      counts_by_kind: { "x<y" => 1 }
    )
    html = res.to_html
    assert_includes html, 'data-expected="&lt;a &quot;1&quot;&gt;"'
    assert_includes html, 'data-kind="x&lt;y"'
    assert_includes html, ">&#39;b&#39;&amp;c</span>"
  end

  def test_validation_errors
    [0, -1, 1.5, Float::NAN, Float::INFINITY, nil, "2"].each do |bad|
      assert_raises(ArgumentError, "chunks(#{bad.inspect})") { Mora::Kana.chunks("がっこう", bad) }
      assert_raises(ArgumentError, "chunks(max_mora: #{bad.inspect})") { Mora::Kana.chunks("がっこう", max_mora: bad) }
    end
    assert_raises(ArgumentError) { Mora::Kana.chunks("がっこう", 2, max_mora: 2) }

    [:invalid, "invalid", nil, 123].each do |bad|
      assert_raises(ArgumentError, "romaji(#{bad.inspect})") { Mora::Kana.romaji("あ", long_vowels: bad) }
      assert_raises(ArgumentError, "confusables(#{bad.inspect})") { Mora::Kana.confusables("ば", kind: bad) }
      assert_raises(ArgumentError, "confusables empty(#{bad.inspect})") { Mora::Kana.confusables("", kind: bad) }
    end

    [Float::NAN, Float::INFINITY, -Float::INFINITY, "abc"].each do |bad|
      assert_raises(ArgumentError, "distractors(seed: #{bad.inspect})") { Mora::Kana.distractors("はし", seed: bad) }
      assert_raises(ArgumentError, "distractors count 0(seed: #{bad.inspect})") { Mora::Kana.distractors("はし", count: 0, seed: bad) }
    end

    [-1, 1.5, Float::NAN, Float::INFINITY, "0"].each do |bad|
      assert_raises(ArgumentError, "long_vowels(starts: [#{bad.inspect}])") { Mora::Kana.long_vowels("あ", starts: [bad]) }
    end
  end

  def test_long_vowels_unsorted_starts
    assert_equal [], Mora::Kana.long_vowels("いいおもう", starts: [2, 0], pos: %w[v5u adj-i])
  end

  def test_small_ka_ke_consonants_and_distractors
    %w[ゕ ゖ ヵ ヶ].each do |ch|
      assert_equal "k", Mora::Kana::Tables.consonant_of(ch)
    end
    forbidden = %w[がっこおう コーーヒー ゕあ ゖえ ヵー ヶー がこっう さゃ ツャ ソャ]
    %w[がっこう コーヒー パーティー ゕ ゖ ヵ ヶ う].each do |word|
      pool = Mora::Kana.distractors(word, count: 100, seed: 42)
      forbidden.each do |bad|
        refute_includes pool, bad, "distractors(#{word.inspect}) must not include #{bad.inspect}"
      end
      refute pool.any? { |w| w.include?("ゔ") }, "distractors(#{word.inspect}) must not introduce ゔ"
    end
    assert Mora::Kana.distractors("ゔぁう", count: 100, seed: 42).any? { |w| w.include?("ゔぁゔ") }
  end

  def test_nested_immutability
    assert Mora::Kana::Tables::VOWEL_ROWS.values.all?(&:frozen?)
    assert Mora::Kana::Tables::LONG_VOWEL_FOLLOWERS.values.all?(&:frozen?)
    assert Mora::Kana::Tables::VISUAL_GROUPS_HIRA.all?(&:frozen?)
    assert Mora::Kana::Tables::VISUAL_GROUPS_KATA.all?(&:frozen?)
    assert Mora::Kana::Tables::PHONETIC_EXTRA_HIRA.all?(&:frozen?)
    assert Mora::Kana::Tables::PHONETIC_EXTRA_KATA.all? { |g| g.frozen? && g.all?(&:frozen?) }
    assert Mora::Kana::Tables::DAKUTEN_CHARS.all?(&:frozen?)
    assert Mora::Kana::Tables::HANDAKUTEN_CHARS.all?(&:frozen?)
    assert Mora::Kana::Tables::FALLBACK_KATA.all?(&:frozen?)
    assert Mora::Kana::Tables::SOKUON_FOLLOW_KATA.all?(&:frozen?)
    assert Mora::Kana::Tables::DAKUTEN_PAIRS.all? { |k, v| k.frozen? && v.frozen? }

    mutable_word = +"がっこう"
    a = Mora::Kana.analyze(mutable_word)
    refute mutable_word.frozen?
    assert a.text.frozen?
    assert a.units.frozen?
    assert a.units.all?(&:frozen?)
    assert a.script.frozen?
    assert a.hiragana.frozen?
    assert a.katakana.frozen?
    assert a.romaji.frozen?
    assert a.long_vowels.frozen?
    assert a.features.frozen?
    assert a.chunks.frozen?
    assert a.chunks.all?(&:frozen?)

    mutable_exp = +"パーティー"
    mutable_act = +"パーディー"
    d = Mora::Kana.diff(mutable_exp, mutable_act)
    refute mutable_exp.frozen?
    refute mutable_act.frozen?
    assert d.frozen?
    assert d.expected.frozen?
    assert d.actual.frozen?
    assert d.ops.frozen?
    assert d.counts_by_kind.frozen?
    assert d.counts_by_kind.keys.all?(&:frozen?)
    d.ops.each do |entry|
      assert entry.frozen?
      entry.each_value { |v| assert v.frozen? if v.is_a?(String) }
    end
  end
end
