# SPDX-License-Identifier: MIT
# frozen_string_literal: true

require "set"
require_relative "tables"

module Mora
  module Kana
    module Confusables
      MASK32 = 0xFFFFFFFF
      SMALL_KA_KE = Set["ゕ", "ゖ", "ヵ", "ヶ"].freeze

      def self.fnv1a_32(str)
        h = 0x811c9dc5
        str.to_s.each_byte do |b|
          h ^= b
          h = ((h * 0x01000193) & MASK32)
        end
        h
      end

      def self.mulberry32(seed)
        state = seed & MASK32
        lambda do
          state = (state + 0x6D2B79F5) & MASK32
          t = imul32(state ^ (state >> 15), 1 | state)
          t = (t + imul32(t ^ (t >> 7), 61 | t)) ^ t
          t &= MASK32
          ((t ^ (t >> 14)) & MASK32) / 4_294_967_296.0
        end
      end

      def self.imul32(a, b)
        ((a & MASK32) * (b & MASK32)) & MASK32
      end

      def self.visual_candidates(unit)
        return [] if unit.nil? || unit.length != 1

        if Tables::VISUAL_MAP_KATA.key?(unit)
          Tables::VISUAL_MAP_KATA[unit].dup
        elsif Tables::VISUAL_MAP_HIRA.key?(unit)
          Tables::VISUAL_MAP_HIRA[unit].dup
        else
          []
        end
      end

      def self.voicing_candidates(unit)
        pair = Tables.voicing_pair_unit(unit)
        pair ? [pair] : []
      end

      def self.handakuten_candidates(unit)
        pair = Tables.handakuten_pair_unit(unit)
        pair ? [pair] : []
      end

      def self.bp_candidates(unit)
        pair = Tables.bp_pair_unit(unit)
        pair ? [pair] : []
      end

      def self.phonetic_candidates(unit)
        return [] if unit.nil? || unit.empty?

        out = []
        voicing_candidates(unit).each { |c| out << c }
        handakuten_candidates(unit).each { |c| out << c }
        bp_candidates(unit).each { |c| out << c }
        extras = Tables::PHONETIC_EXTRA_MAP_KATA[unit] || Tables::PHONETIC_EXTRA_MAP_HIRA[unit] || []
        extras.each { |c| out << c }
        out.uniq.reject { |c| c == unit }
      end

      def self.vowel_starting_unit?(unit)
        Tables.consonant_of(unit) == ""
      end

      def self.lookup(unit, kind: :all)
        unless kind.is_a?(Symbol) || kind.is_a?(String)
          raise ArgumentError, "Unknown confusable kind: #{kind.inspect}"
        end

        mode = kind.to_sym
        unless %i[visual voicing handakuten bp phonetic all].include?(mode)
          raise ArgumentError, "Unknown confusable kind: #{kind.inspect}"
        end

        return [] if unit.nil? || unit.empty?

        case mode
        when :visual
          visual_candidates(unit).reject { |c| c == unit }.uniq
        when :voicing
          voicing_candidates(unit).reject { |c| c == unit }.uniq
        when :handakuten
          handakuten_candidates(unit).reject { |c| c == unit }.uniq
        when :bp
          bp_candidates(unit).reject { |c| c == unit }.uniq
        when :phonetic
          phonetic_candidates(unit)
        when :all
          out = []
          voicing_candidates(unit).each { |c| out << c }
          handakuten_candidates(unit).each { |c| out << c }
          bp_candidates(unit).each { |c| out << c }
          visual_candidates(unit).each { |c| out << c }
          phonetic_candidates(unit).each { |c| out << c }
          out.uniq.reject { |c| c == unit }
        end
      end

      def self.distractors(word, count: 3, seed: nil)
        if !seed.nil? && !(seed.is_a?(Integer) || (seed.is_a?(Float) && seed.finite?))
          raise ArgumentError, "seed must be a finite number (got #{seed.inspect})"
        end

        return [] if word.nil? || count <= 0

        units = Tables.units(word)
        return [] if units.empty?

        normalized_word = units.join
        script = Tables.script_of(normalized_word)
        kata = script == "kata"
        skip_u_to_vu = script == "hira" && !normalized_word.include?("ゔ")
        candidates = []

        add = lambda do |val|
          next if val.nil? || val.empty? || val == normalized_word || val == word
          candidates << val unless candidates.include?(val)
        end

        # 1. Voicing / handakuten / b-p flips
        units.each_with_index do |u, i|
          [
            Tables.voicing_pair_unit(u),
            Tables.handakuten_pair_unit(u),
            Tables.bp_pair_unit(u)
          ].compact.each do |alt|
            next if skip_u_to_vu && u.start_with?("う") && alt.start_with?("ゔ")

            copy = units.dup
            copy[i] = alt
            add.call(copy.join)
          end
        end

        # 2. Visual confusables
        units.each_with_index do |u, i|
          visual_candidates(u).each do |alt|
            copy = units.dup
            copy[i] = alt
            add.call(copy.join)
          end
        end

        # 3. Vowel-length shifts
        units.each_with_index do |u, i|
          if u == Tables::CHOUON
            copy = units.dup
            copy.delete_at(i)
            add.call(copy.join)
          elsif i > 0 && Tables.vowel_of(units[i - 1]) == Tables.to_hiragana(u)
            copy = units.dup
            copy.delete_at(i)
            add.call(copy.join)
          elsif !Tables::SPECIAL_DEPENDENT.include?(u) && !SMALL_KA_KE.include?(u)
            v = Tables.vowel_of(u)
            next_u = units[i + 1]
            already_lengthened = next_u && (
              Tables::SPECIAL_DEPENDENT.include?(next_u) ||
              (v && Tables::LONG_VOWEL_FOLLOWERS[v]&.include?(Tables.to_hiragana(next_u)))
            )
            if v && !already_lengthened
              ins = kata ? Tables::CHOUON : v
              copy = units.dup
              copy.insert(i + 1, ins)
              add.call(copy.join)
            end
          end
        end

        # 4. Sokuon / hatsuon toggles
        sokuon = kata ? "ッ" : "っ"
        sokuon_follow = kata ? Tables::SOKUON_FOLLOW_KATA : Tables::SOKUON_FOLLOW_HIRA
        units.each_with_index do |u, i|
          if Tables::SOKUON.include?(u) || Tables::HATSUON.include?(u)
            copy = units.dup
            copy.delete_at(i)
            add.call(copy.join)
          elsif i > 0 && sokuon_follow.include?(u[0]) && !Tables::SPECIAL_DEPENDENT.include?(units[i - 1])
            copy = units.dup
            copy.insert(i, sokuon)
            add.call(copy.join)
          end
        end

        # 5. Phonetic confusables & adjacent swap
        units.each_with_index do |u, i|
          phonetic_candidates(u).each do |alt|
            next if skip_u_to_vu && u.start_with?("う") && alt.start_with?("ゔ")

            copy = units.dup
            copy[i] = alt
            add.call(copy.join)
          end
        end

        (0...(units.length - 1)).each do |i|
          next if units[i] == units[i + 1]
          # Avoid placing sokuon (っ/ッ) immediately before a vowel-starting unit (e.g. "がこっう")
          next if Tables::SOKUON.include?(units[i]) && i + 2 < units.length && vowel_starting_unit?(units[i + 2])
          next if Tables::SOKUON.include?(units[i + 1]) && vowel_starting_unit?(units[i])

          copy = units.dup
          copy[i], copy[i + 1] = copy[i + 1], copy[i]
          add.call(copy.join)
        end

        # 6. Fallback single-mora replacements if pool is smaller than count
        if candidates.length < count
          pool = kata ? Tables::FALLBACK_KATA : Tables::FALLBACK_HIRA
          pool.each do |ch|
            break if candidates.length >= count + 6

            copy = units.dup
            copy[-1] = ch
            add.call(copy.join)
          end
        end

        rng = mulberry32(seed.nil? ? fnv1a_32(normalized_word) : seed.to_i)
        shuffled = candidates.dup
        (shuffled.length - 1).downto(1) do |i|
          j = (rng.call * (i + 1)).floor
          shuffled[i], shuffled[j] = shuffled[j], shuffled[i]
        end

        shuffled.first(count)
      end
    end
  end
end
