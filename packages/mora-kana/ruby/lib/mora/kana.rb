# SPDX-License-Identifier: MIT
# frozen_string_literal: true

require "set"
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

    CHUNKS_UNSET = Object.new.freeze
    private_constant :CHUNKS_UNSET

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
      norm_starts = Array(starts).map do |s|
        unless s.is_a?(Integer) && s >= 0
          raise ArgumentError, "starts entries must be non-negative integers (got #{s.inspect})"
        end

        s
      end
      norm_pos = Array(pos).map(&:to_s)
      norm_starts = [0] if norm_starts.empty? && !norm_pos.empty?

      pairs = norm_starts.each_with_index
                         .map { |s, idx| [s, norm_pos[idx].to_s] }
                         .sort_by.with_index { |(s, _), idx| [s, idx] }
      sorted_starts = pairs.map(&:first)
      sorted_pos = pairs.map(&:last)

      unit_list = Tables.units(text)
      return [] if unit_list.length < 2

      boundary_set = Set.new(sorted_starts.select { |idx| idx > 0 })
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

        if !norm_pos.empty? && !sorted_starts.empty?
          sorted_starts.each_with_index do |s, idx|
            next_s = idx + 1 < sorted_starts.length ? sorted_starts[idx + 1] : unit_list.length
            next unless i >= s && i < next_s

            morph_end = next_s - 1
            m_pos = sorted_pos[idx]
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

    def chunks(text, size = CHUNKS_UNSET, max_mora: CHUNKS_UNSET)
      if !size.equal?(CHUNKS_UNSET) && !max_mora.equal?(CHUNKS_UNSET)
        raise ArgumentError, "pass either positional size or max_mora:, not both"
      end

      limit = if !size.equal?(CHUNKS_UNSET)
                size
              elsif !max_mora.equal?(CHUNKS_UNSET)
                max_mora
              else
                2
              end
      unless limit.is_a?(Integer) && limit >= 1
        raise ArgumentError, "max_mora must be an integer >= 1 (got #{limit.inspect})"
      end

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
      raw = text.to_s
      str = raw.frozen? ? raw : raw.dup.freeze
      unit_list = units(str).map(&:freeze).freeze
      Analysis.new(
        text: str,
        units: unit_list,
        mora_count: unit_list.length,
        script: script_of(str).freeze,
        hiragana: to_hiragana(str).freeze,
        katakana: to_katakana(str).freeze,
        romaji: romaji(str).freeze,
        long_vowels: long_vowels(str).freeze,
        features: features(str),
        chunks: chunks(str).map(&:freeze).freeze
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
