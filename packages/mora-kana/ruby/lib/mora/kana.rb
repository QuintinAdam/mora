# SPDX-License-Identifier: MIT
# frozen_string_literal: true

require_relative "kana/version"
require_relative "kana/tables"
require_relative "kana/romaji"
require_relative "kana/diff"
require_relative "kana/confusables"

module Mora
  module Kana
    Analysis = Data.define(
      :text,
      :units,
      :mora_count,
      :script,
      :hiragana,
      :katakana,
      :romaji,
      :long_vowels,
      :features,
      :chunks
    ) do
      def to_h
        {
          text: text,
          units: units,
          mora_count: mora_count,
          script: script,
          hiragana: hiragana,
          katakana: katakana,
          romaji: romaji,
          long_vowels: long_vowels,
          features: features,
          chunks: chunks
        }
      end
    end

    module_function

    def units(text)
      Tables.units(text)
    end

    def mora_count(text)
      Tables.units(text).length
    end

    def to_hiragana(text)
      Tables.to_hiragana(text)
    end

    def to_katakana(text)
      Tables.to_katakana(text)
    end

    def romaji(text, long_vowels: :kana)
      Romaji.transliterate(text, long_vowels: long_vowels)
    end

    def script_of(text)
      Tables.script_of(text)
    end

    def dakuten_pair(char)
      return nil if char.nil? || char.empty?

      Tables::DAKUTEN_PAIRS[char]
    end

    def handakuten_pair(char)
      return nil if char.nil? || char.empty?

      Tables::HANDAKUTEN_PAIRS[char]
    end

    def vowel_of(unit)
      Tables.vowel_of(unit)
    end

    def long_vowels(text, starts: [], pos: [])
      unit_list = Tables.units(text)
      return [] if unit_list.length < 2

      norm_starts = Array(starts).map(&:to_i)
      norm_pos = Array(pos).map(&:to_s)
      norm_starts = [0] if norm_starts.empty? && !norm_pos.empty?

      boundary_set = norm_starts.reject { |idx| idx <= 0 }
      results = []

      unit_list.each_with_index do |unit, i|
        next if i == 0
        next if boundary_set.include?(i)

        h = Tables.to_hiragana(unit)
        prev_v = Tables.vowel_of(unit_list[i - 1])
        next unless prev_v

        is_long = if h == Tables::CHOUON
                    true
                  else
                    followers = Tables::LONG_VOWEL_FOLLOWERS[prev_v]
                    !followers.nil? && followers.include?(h)
                  end
        next unless is_long

        if !norm_pos.empty? && !norm_starts.empty?
          norm_starts.each_with_index do |s, idx|
            next_s = idx + 1 < norm_starts.length ? norm_starts[idx + 1] : unit_list.length
            next unless i >= s && i < next_s

            morph_end = next_s - 1
            m_pos = norm_pos[idx].to_s
            if i == morph_end
              skip = (h == "う" && Tables::GODAN_U_POS_PATTERNS.any? { |pat| m_pos.include?(pat) }) ||
                     (h == "い" && Tables::I_ADJ_POS_PATTERNS.any? { |pat| m_pos.include?(pat) })
              is_long = false if skip
            end
            break
          end
        end

        results << i if is_long
      end

      results
    end

    def features(text)
      str = text.to_s
      unit_list = Tables.units(str)
      {
        sokuon: unit_list.any? { |u| Tables::SOKUON.include?(u) },
        yoon: unit_list.any? { |u| u.length >= 2 },
        long: unit_list.include?(Tables::CHOUON) || !long_vowels(str).empty?,
        dakuten: str.each_char.any? { |c| Tables::DAKUTEN_CHARS.include?(c) },
        handakuten: str.each_char.any? { |c| Tables::HANDAKUTEN_CHARS.include?(c) },
        n: unit_list.any? { |u| Tables::HATSUON.include?(u) }
      }.freeze
    end

    def chunks(text, size = nil, max_mora: 2)
      limit = size.nil? ? max_mora : size
      raise ArgumentError, "max_mora must be >= 1" if limit < 1

      unit_list = Tables.units(text)
      return [] if unit_list.empty?

      # Group each base mora with any immediately following dependent specials (っ/ん/ー)
      clusters = []
      unit_list.each do |unit|
        if !clusters.empty? && Tables::SPECIAL_DEPENDENT.include?(unit)
          clusters[-1] << unit
        else
          clusters << [unit]
        end
      end

      packed = []
      current = []
      clusters.each do |cluster|
        if !current.empty? && current.length + cluster.length > limit
          packed << current.join
          current = cluster.dup
        else
          current.concat(cluster)
        end
      end
      packed << current.join unless current.empty?
      packed
    end

    def analyze(text)
      str = text.to_s
      unit_list = units(str).freeze
      Analysis.new(
        text: str.freeze,
        units: unit_list,
        mora_count: unit_list.length,
        script: script_of(str).freeze,
        hiragana: to_hiragana(str).freeze,
        katakana: to_katakana(str).freeze,
        romaji: romaji(str).freeze,
        long_vowels: long_vowels(str).freeze,
        features: features(str),
        chunks: chunks(str).freeze
      )
    end

    def diff(expected, actual, particles: [], allow_long_vowel_variants: true)
      Diff.compute(expected, actual, particles: particles, allow_long_vowel_variants: allow_long_vowel_variants)
    end

    def confusables(unit, kind: :all)
      Confusables.lookup(unit, kind: kind)
    end

    def distractors(word, count: 3, seed: nil)
      Confusables.distractors(word, count: count, seed: seed)
    end
  end
end
