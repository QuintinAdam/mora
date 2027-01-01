# SPDX-License-Identifier: MIT
# frozen_string_literal: true

require_relative "tables"

module Mora
  module Kana
    class DiffResult
      attr_reader :expected, :actual, :ops, :mora_error_rate, :counts_by_kind

      def initialize(expected:, actual:, ops:, mora_error_rate:, counts_by_kind:)
        @expected = expected
        @actual = actual
        @ops = ops.map(&:freeze).freeze
        @mora_error_rate = mora_error_rate
        @counts_by_kind = counts_by_kind.freeze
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
      EPS = 1e-9

      def self.escape_html(str)
        str.to_s
           .gsub("&", "&amp;")
           .gsub("<", "&lt;")
           .gsub(">", "&gt;")
           .gsub('"', "&quot;")
           .gsub("'", "&#39;")
      end

      def self.lengthener_at?(units, idx)
        return false if idx < 0 || idx >= units.length

        h = Tables.to_hiragana(units[idx])
        return true if h == Tables::CHOUON
        return false if idx == 0

        prev_v = Tables.vowel_of(units[idx - 1])
        return false unless prev_v

        followers = Tables::LONG_VOWEL_FOLLOWERS[prev_v]
        followers ? followers.include?(h) : false
      end

      def self.long_vowel_variant_pair?(exp_units, i, act_units, j)
        he = Tables.to_hiragana(exp_units[i])
        ha = Tables.to_hiragana(act_units[j])
        return false if he == ha

        prev_e_v = i > 0 ? Tables.vowel_of(exp_units[i - 1]) : nil
        prev_a_v = j > 0 ? Tables.vowel_of(act_units[j - 1]) : nil

        if prev_e_v
          followers = Tables::LONG_VOWEL_FOLLOWERS[prev_e_v]
          if followers && followers.include?(he) && followers.include?(ha)
            return true
          end
        end

        if prev_a_v
          followers = Tables::LONG_VOWEL_FOLLOWERS[prev_a_v]
          if followers && followers.include?(he) && followers.include?(ha)
            return true
          end
        end

        false
      end

      def self.classify_sub(exp_units, i, act_units, j, particle_set, allow_long_vowel_variants)
        orig_e = exp_units[i]
        orig_a = act_units[j]
        norm_e = Tables.to_hiragana(orig_e)
        norm_a = Tables.to_hiragana(orig_a)

        return [0.0, "match", nil] if norm_e == norm_a

        if particle_set.include?(i)
          allowed = Tables::PARTICLE_READINGS[norm_e]
          return [0.0, "match", nil] if allowed && norm_a == allowed

          return [1.0, "substitute", "particle_misread"]
        end

        if long_vowel_variant_pair?(exp_units, i, act_units, j)
          return allow_long_vowel_variants ? [0.0, "match", nil] : [0.55, "substitute", "vowel_length_confused"]
        end

        if (norm_e == Tables::CHOUON && %w[あ い う え お].include?(norm_a)) ||
           (norm_a == Tables::CHOUON && %w[あ い う え お].include?(norm_e))
          return [0.55, "substitute", "vowel_length_confused"]
        end

        return [0.55, "substitute", "voicing"] if Tables.voicing_pair_unit(norm_e) == norm_a
        return [0.55, "substitute", "handakuten"] if Tables.handakuten_pair_unit(norm_e) == norm_a
        return [0.55, "substitute", "bp_confusion"] if Tables.bp_pair_unit(norm_e) == norm_a

        return [0.75, "substitute", "visual_confusable"] if Tables.visual_confusable?(orig_e, orig_a)

        ce = Tables.consonant_of(norm_e)
        ca = Tables.consonant_of(norm_a)
        ve = Tables.vowel_of(norm_e)
        va = Tables.vowel_of(norm_a)
        if (!ce.nil? && !ce.empty? && ce == ca) || (!ve.nil? && ve == va)
          return [0.75, "substitute", "substitution"]
        end

        [1.0, "substitute", "substitution"]
      end

      def self.classify_missing(exp_units, i, particle_set)
        return "particle_dropped" if particle_set.include?(i)

        u = exp_units[i]
        return "sokuon_dropped" if Tables::SOKUON.include?(u)
        return "hatsuon_dropped" if Tables::HATSUON.include?(u)
        return "vowel_length_shortened" if lengthener_at?(exp_units, i)

        "mora_dropped"
      end

      def self.classify_extra(act_units, j)
        u = act_units[j]
        return "sokuon_added" if Tables::SOKUON.include?(u)
        return "hatsuon_added" if Tables::HATSUON.include?(u)
        return "vowel_length_added" if lengthener_at?(act_units, j)

        "mora_added"
      end

      def self.compute(expected, actual, particles: [], allow_long_vowel_variants: true)
        exp_units = Tables.units(expected)
        act_units = Tables.units(actual)
        particle_set = Array(particles).map(&:to_i).freeze

        n = exp_units.length
        m = act_units.length

        dp = Array.new(n + 1) { Array.new(m + 1, 0.0) }
        (1..n).each { |i| dp[i][0] = i.to_f }
        (1..m).each { |j| dp[0][j] = j.to_f }

        sub_cache = Array.new(n) { Array.new(m) }

        (1..n).each do |i|
          (1..m).each do |j|
            sub_info = classify_sub(exp_units, i - 1, act_units, j - 1, particle_set, allow_long_vowel_variants)
            sub_cache[i - 1][j - 1] = sub_info
            diag = dp[i - 1][j - 1] + sub_info[0]
            up   = dp[i - 1][j] + 1.0
            left = dp[i][j - 1] + 1.0
            dp[i][j] = [diag, up, left].min
          end
        end

        ops = []
        i = n
        j = m
        while i > 0 || j > 0
          if i > 0 && j > 0
            cost, op, kind = sub_cache[i - 1][j - 1]
            diag = dp[i - 1][j - 1] + cost
            up   = dp[i - 1][j] + 1.0
            left = dp[i][j - 1] + 1.0
            if diag <= up + EPS && diag <= left + EPS
              ops << {
                op: op,
                expected: exp_units[i - 1],
                actual: act_units[j - 1],
                kind: kind,
                cost: cost,
                expected_index: i - 1,
                actual_index: j - 1
              }
              i -= 1
              j -= 1
              next
            end
          end

          if i > 0 && (j == 0 || dp[i - 1][j] + 1.0 <= dp[i][j - 1] + 1.0 + EPS)
            ops << {
              op: "missing",
              expected: exp_units[i - 1],
              actual: nil,
              kind: classify_missing(exp_units, i - 1, particle_set),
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
              kind: classify_extra(act_units, j - 1),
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

        total_cost = dp[n][m]
        mer = if n == 0
                m == 0 ? 0.0 : m.to_f
              else
                (total_cost / n.to_f).round(4)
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
