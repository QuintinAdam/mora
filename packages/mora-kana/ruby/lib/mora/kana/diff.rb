# SPDX-License-Identifier: MIT
# frozen_string_literal: true

require "set"
require_relative "tables"

module Mora
  module Kana
    class DiffResult
      attr_reader :expected, :actual, :ops, :mora_error_rate, :counts_by_kind

      def initialize(expected:, actual:, ops:, mora_error_rate:, counts_by_kind:)
        @expected = expected.frozen? ? expected : expected.dup.freeze
        @actual = actual.frozen? ? actual : actual.dup.freeze
        @ops = ops.map do |entry|
          entry.transform_values { |v| v.is_a?(String) && !v.frozen? ? v.dup.freeze : v }.freeze
        end.freeze
        @mora_error_rate = mora_error_rate
        @counts_by_kind = counts_by_kind.transform_keys { |k| k.is_a?(String) && !k.frozen? ? k.dup.freeze : k }.freeze
        freeze
      end

      def match?
        @ops.all? { |entry| entry[:op] == "match" }
      end

      def to_h
        {
          expected: @expected,
          actual: @actual,
          match: match?,
          mora_error_rate: @mora_error_rate,
          ops: @ops,
          counts_by_kind: @counts_by_kind
        }
      end

      def to_html
        inner = @ops.map do |entry|
          op = entry[:op]
          kind = entry[:kind]
          exp_esc = Diff.escape_html(entry[:expected].to_s)
          act_esc = Diff.escape_html(entry[:actual].to_s)

          case op
          when "match"
            %(<span class="mora-diff-op mora-diff-match" data-op="match" aria-label="match: #{act_esc}">#{act_esc}</span>)
          when "substitute"
            kind_esc = Diff.escape_html(kind.to_s)
            %(<span class="mora-diff-op mora-diff-substitute mora-diff-#{kind_esc}" data-op="substitute" data-kind="#{kind_esc}" data-expected="#{exp_esc}" aria-label="#{kind_esc}: expected #{exp_esc}, got #{act_esc}">#{act_esc}</span>)
          when "missing"
            kind_esc = Diff.escape_html(kind.to_s)
            %(<span class="mora-diff-op mora-diff-missing mora-diff-#{kind_esc}" data-op="missing" data-kind="#{kind_esc}" data-expected="#{exp_esc}" aria-label="#{kind_esc}: missing #{exp_esc}">[ ]</span>)
          when "extra"
            kind_esc = Diff.escape_html(kind.to_s)
            %(<span class="mora-diff-op mora-diff-extra mora-diff-#{kind_esc}" data-op="extra" data-kind="#{kind_esc}" aria-label="#{kind_esc}: extra #{act_esc}">#{act_esc}</span>)
          end
        end.join

        %(<span class="mora-diff">#{inner}</span>)
      end
    end

    module Diff
      VOWEL_KANA = Set["あ", "い", "う", "え", "お"].freeze

      def self.escape_html(str)
        str.to_s
           .gsub("&", "&amp;")
           .gsub("<", "&lt;")
           .gsub(">", "&gt;")
           .gsub('"', "&quot;")
           .gsub("'", "&#39;")
      end

      def self.lengthener_at?(norm_units, vowels, idx)
        return false if idx < 0 || idx >= norm_units.length

        h = norm_units[idx]
        return true if h == Tables::CHOUON
        return false if idx == 0

        prev_v = vowels[idx - 1]
        return false unless prev_v

        followers = Tables::LONG_VOWEL_FOLLOWERS[prev_v]
        followers ? followers.include?(h) : false
      end

      def self.long_vowel_variant_pair?(he, ha, prev_e_v, prev_a_v)
        return false if he == ha
        return false if prev_e_v.nil? || prev_e_v != prev_a_v

        followers = Tables::LONG_VOWEL_FOLLOWERS[prev_e_v]
        !followers.nil? && followers.include?(he) && followers.include?(ha)
      end

      def self.classify_sub(orig_e, orig_a, norm_e, norm_a, prev_e_v, prev_a_v, ce, ca, ve, va, i, particle_set, allow_long_vowel_variants)
        return [0, "match", nil] if norm_e == norm_a

        if particle_set.include?(i)
          allowed = Tables::PARTICLE_READINGS[norm_e]
          return [0, "match", nil] if allowed && norm_a == allowed

          return [100, "substitute", "particle_misread"]
        end

        if long_vowel_variant_pair?(norm_e, norm_a, prev_e_v, prev_a_v)
          return allow_long_vowel_variants ? [0, "match", nil] : [55, "substitute", "vowel_length_confused"]
        end

        if (norm_e == Tables::CHOUON && VOWEL_KANA.include?(norm_a)) ||
           (norm_a == Tables::CHOUON && VOWEL_KANA.include?(norm_e))
          return [55, "substitute", "vowel_length_confused"]
        end

        return [55, "substitute", "voicing"] if Tables.voicing_pair_unit(norm_e) == norm_a
        return [55, "substitute", "handakuten"] if Tables.handakuten_pair_unit(norm_e) == norm_a
        return [55, "substitute", "bp_confusion"] if Tables.bp_pair_unit(norm_e) == norm_a

        return [75, "substitute", "visual_confusable"] if Tables.visual_confusable?(orig_e, orig_a)

        if (!ce.nil? && !ce.empty? && ce == ca) || (!ve.nil? && ve == va)
          return [75, "substitute", "substitution"]
        end

        [100, "substitute", "substitution"]
      end

      def self.classify_missing(exp_units, exp_norm, exp_vowels, i, particle_set)
        return "particle_dropped" if particle_set.include?(i)

        u = exp_units[i]
        return "sokuon_dropped" if Tables::SOKUON.include?(u)
        return "hatsuon_dropped" if Tables::HATSUON.include?(u)
        return "vowel_length_shortened" if lengthener_at?(exp_norm, exp_vowels, i)

        "mora_dropped"
      end

      def self.classify_extra(act_units, act_norm, act_vowels, j)
        u = act_units[j]
        return "sokuon_added" if Tables::SOKUON.include?(u)
        return "hatsuon_added" if Tables::HATSUON.include?(u)
        return "vowel_length_added" if lengthener_at?(act_norm, act_vowels, j)

        "mora_added"
      end

      def self.compute(expected, actual, particles: [], allow_long_vowel_variants: true)
        exp_units = Tables.units(expected)
        act_units = Tables.units(actual)
        exp_norm = exp_units.map { |u| Tables.to_hiragana(u) }
        act_norm = act_units.map { |u| Tables.to_hiragana(u) }
        exp_vowels = exp_norm.map { |h| Tables.vowel_of(h) }
        act_vowels = act_norm.map { |h| Tables.vowel_of(h) }
        exp_consonants = exp_norm.map { |h| Tables.consonant_of(h) }
        act_consonants = act_norm.map { |h| Tables.consonant_of(h) }
        particle_set = Set.new(Array(particles).map(&:to_i))

        n = exp_units.length
        m = act_units.length

        dp = Array.new(n + 1) { Array.new(m + 1, 0) }
        (1..n).each { |i| dp[i][0] = i * 100 }
        (1..m).each { |j| dp[0][j] = j * 100 }

        sub_cache = Array.new(n) { Array.new(m) }

        (1..n).each do |i|
          ei = i - 1
          orig_e = exp_units[ei]
          norm_e = exp_norm[ei]
          prev_e_v = ei > 0 ? exp_vowels[ei - 1] : nil
          ce = exp_consonants[ei]
          ve = exp_vowels[ei]

          (1..m).each do |j|
            aj = j - 1
            prev_a_v = aj > 0 ? act_vowels[aj - 1] : nil
            sub_info = classify_sub(
              orig_e, act_units[aj], norm_e, act_norm[aj],
              prev_e_v, prev_a_v, ce, act_consonants[aj], ve, act_vowels[aj],
              ei, particle_set, allow_long_vowel_variants
            )
            sub_cache[ei][aj] = sub_info
            diag = dp[ei][aj] + sub_info[0]
            up   = dp[ei][j] + 100
            left = dp[i][aj] + 100
            dp[i][j] = [diag, up, left].min
          end
        end

        ops = []
        i = n
        j = m
        while i > 0 || j > 0
          if i > 0 && j > 0
            cost_cents, op, kind = sub_cache[i - 1][j - 1]
            diag = dp[i - 1][j - 1] + cost_cents
            up   = dp[i - 1][j] + 100
            left = dp[i][j - 1] + 100
            if diag <= up && diag <= left
              ops << {
                op: op,
                expected: exp_units[i - 1],
                actual: act_units[j - 1],
                kind: kind,
                cost: cost_cents / 100.0,
                expected_index: i - 1,
                actual_index: j - 1
              }
              i -= 1
              j -= 1
              next
            end
          end

          if i > 0 && (j == 0 || dp[i - 1][j] + 100 <= dp[i][j - 1] + 100)
            ops << {
              op: "missing",
              expected: exp_units[i - 1],
              actual: nil,
              kind: classify_missing(exp_units, exp_norm, exp_vowels, i - 1, particle_set),
              cost: 1.0,
              expected_index: i - 1,
              actual_index: nil
            }
            i -= 1
          else
            ops << {
              op: "extra",
              expected: nil,
              actual: act_units[j - 1],
              kind: classify_extra(act_units, act_norm, act_vowels, j - 1),
              cost: 1.0,
              expected_index: nil,
              actual_index: j - 1
            }
            j -= 1
          end
        end

        ops.reverse!

        counts = {}
        ops.each do |entry|
          next if entry[:op] == "match" || entry[:kind].nil?

          counts[entry[:kind]] = (counts[entry[:kind]] || 0) + 1
        end

        cost_cents = dp[n][m]
        mer = if n == 0
                m == 0 ? 0.0 : m.to_f
              else
                (cost_cents * 200 + n) / (2 * n) / 10_000.0
              end

        DiffResult.new(
          expected: expected.to_s,
          actual: actual.to_s,
          ops: ops,
          mora_error_rate: mer,
          counts_by_kind: counts
        )
      end
    end
  end
end
