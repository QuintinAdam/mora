# SPDX-License-Identifier: MIT
# frozen_string_literal: true

require_relative "tables"

module Mora
  module Kana
    module Romaji
      BASE = {
        "あ" => "a", "い" => "i", "う" => "u", "え" => "e", "お" => "o",
        "か" => "ka", "き" => "ki", "く" => "ku", "け" => "ke", "こ" => "ko",
        "が" => "ga", "ぎ" => "gi", "ぐ" => "gu", "げ" => "ge", "ご" => "go",
        "さ" => "sa", "し" => "shi", "す" => "su", "せ" => "se", "そ" => "so",
        "ざ" => "za", "じ" => "ji", "ず" => "zu", "ぜ" => "ze", "ぞ" => "zo",
        "た" => "ta", "ち" => "chi", "つ" => "tsu", "て" => "te", "と" => "to",
        "だ" => "da", "ぢ" => "ji", "づ" => "zu", "で" => "de", "ど" => "do",
        "な" => "na", "に" => "ni", "ぬ" => "nu", "ね" => "ne", "の" => "no",
        "は" => "ha", "ひ" => "hi", "ふ" => "fu", "へ" => "he", "ほ" => "ho",
        "ば" => "ba", "び" => "bi", "ぶ" => "bu", "べ" => "be", "ぼ" => "bo",
        "ぱ" => "pa", "ぴ" => "pi", "ぷ" => "pu", "ぺ" => "pe", "ぽ" => "po",
        "ま" => "ma", "み" => "mi", "む" => "mu", "め" => "me", "も" => "mo",
        "や" => "ya", "ゆ" => "yu", "よ" => "yo",
        "ら" => "ra", "り" => "ri", "る" => "ru", "れ" => "re", "ろ" => "ro",
        "わ" => "wa", "ゐ" => "i", "ゑ" => "e", "を" => "o",
        "ゔ" => "vu",
        "ぁ" => "a", "ぃ" => "i", "ぅ" => "u", "ぇ" => "e", "ぉ" => "o",
        "ゃ" => "ya", "ゅ" => "yu", "ょ" => "yo", "ゎ" => "wa",
        "ゕ" => "ka", "ゖ" => "ke"
      }.freeze

      DIGRAPHS = {
        # Standard yoon
        "きゃ" => "kya", "きゅ" => "kyu", "きょ" => "kyo",
        "ぎゃ" => "gya", "ぎゅ" => "gyu", "ぎょ" => "gyo",
        "しゃ" => "sha", "しゅ" => "shu", "しょ" => "sho",
        "じゃ" => "ja",  "じゅ" => "ju",  "じょ" => "jo",
        "ちゃ" => "cha", "ちゅ" => "chu", "ちょ" => "cho",
        "ぢゃ" => "ja",  "ぢゅ" => "ju",  "ぢょ" => "jo",
        "にゃ" => "nya", "にゅ" => "nyu", "にょ" => "nyo",
        "ひゃ" => "hya", "ひゅ" => "hyu", "ひょ" => "hyo",
        "びゃ" => "bya", "びゅ" => "byu", "びょ" => "byo",
        "ぴゃ" => "pya", "ぴゅ" => "pyu", "ぴょ" => "pyo",
        "みゃ" => "mya", "みゅ" => "myu", "みょ" => "myo",
        "りゃ" => "rya", "りゅ" => "ryu", "りょ" => "ryo",
        # Modern loanword digraphs
        "てぃ" => "ti",  "てゅ" => "tyu", "てぇ" => "te",
        "でぃ" => "di",  "でゅ" => "dyu", "でぇ" => "de",
        "しぇ" => "she", "じぇ" => "je",  "ちぇ" => "che",
        "うぃ" => "wi",  "うぇ" => "we",  "うぉ" => "wo", "うぁ" => "wa",
        "ふぁ" => "fa",  "ふぃ" => "fi",  "ふぇ" => "fe", "ふぉ" => "fo", "ふゅ" => "fyu", "ふょ" => "fyo",
        "ゔぁ" => "va",  "ゔぃ" => "vi",  "ゔぇ" => "ve", "ゔぉ" => "vo", "ゔゅ" => "vyu", "ゔょ" => "vyo",
        "とぅ" => "tu",  "どぅ" => "du",
        "つぁ" => "tsa", "つぃ" => "tsi", "つぇ" => "tse", "つぉ" => "tso",
        "くぁ" => "kwa", "くぃ" => "kwi", "くぇ" => "kwe", "くぉ" => "kwo", "くゎ" => "kwa",
        "ぐぁ" => "gwa", "ぐぃ" => "gwi", "ぐぇ" => "gwe", "ぐぉ" => "gwo", "ぐゎ" => "gwa",
        "すぃ" => "si",  "ずぃ" => "zi",  "いぇ" => "ye"
      }.freeze

      MACRONS = {
        "a" => "ā",
        "i" => "ī",
        "u" => "ū",
        "e" => "ē",
        "o" => "ō"
      }.freeze

      VOWELS = %w[a i u e o].freeze
      MACRON_CHARS = MACRONS.values.freeze

      def self.transliterate(text, long_vowels: :kana)
        unless long_vowels.is_a?(Symbol) || long_vowels.is_a?(String)
          raise ArgumentError, "long_vowels must be :kana or :macron (got #{long_vowels.inspect})"
        end

        mode = long_vowels.to_sym
        raise ArgumentError, "long_vowels must be :kana or :macron (got #{long_vowels.inspect})" unless %i[kana macron].include?(mode)

        out = +""
        kana_buf = +""

        text.to_s.each_char do |ch|
          if Tables.kana_char?(ch)
            kana_buf << ch
          else
            unless kana_buf.empty?
              out << transliterate_run(kana_buf, mode)
              kana_buf.clear
            end
            out << ch
          end
        end
        out << transliterate_run(kana_buf, mode) unless kana_buf.empty?
        out
      end

      def self.unit_romaji(unit)
        h = Tables.to_hiragana(unit)
        return nil if h.empty? || Tables::SPECIAL_DEPENDENT.include?(h)
        return DIGRAPHS[h] if DIGRAPHS.key?(h)
        return BASE[h] if BASE.key?(h)

        # Fallback for unusual multi-char combo
        h.each_char.map { |c| BASE[c] || c }.join
      end

      def self.transliterate_run(kana_text, mode)
        units = Tables.units(kana_text).map { |u| Tables.to_hiragana(u) }
        out = +""

        units.each_with_index do |unit, i|
          if unit == "っ"
            next_r = i + 1 < units.length ? unit_romaji(units[i + 1]) : nil
            if next_r && next_r.start_with?("ch")
              out << "t"
            elsif next_r && !next_r.empty? && !VOWELS.include?(next_r[0])
              out << next_r[0]
            end
          elsif unit == "ん"
            next_r = i + 1 < units.length ? unit_romaji(units[i + 1]) : nil
            if next_r && (VOWELS.include?(next_r[0]) || next_r[0] == "y")
              out << "n'"
            else
              out << "n"
            end
          elsif unit == Tables::CHOUON
            if out.empty?
              out << "-"
            elsif mode == :macron
              last_ch = out[-1]
              if MACRONS.key?(last_ch)
                out[-1] = MACRONS[last_ch]
              elsif !MACRON_CHARS.include?(last_ch)
                out << "-"
              end
            else
              last_ch = out[-1]
              if VOWELS.include?(last_ch)
                out << last_ch
              elsif MACRON_CHARS.include?(last_ch)
                out << last_ch
              else
                out << "-"
              end
            end
          else
            r = unit_romaji(unit) || ""
            if mode == :macron && !out.empty? && r.length == 1
              prev = out[-1]
              # Standard Modified Hepburn macronizes aa, uu, ee, oo, ou (keeping ii and ei)
              if (prev == "a" && r == "a") ||
                 (prev == "u" && r == "u") ||
                 (prev == "e" && r == "e") ||
                 (prev == "o" && (r == "o" || r == "u"))
                out[-1] = MACRONS[prev]
                next
              end
            end
            out << r
          end
        end

        out
      end
    end
  end
end
