# SPDX-License-Identifier: MIT
# frozen_string_literal: true

module Mora
  module Kana
    module Tables
      HIRAGANA_START = 0x3041 # ぁ
      HIRAGANA_END   = 0x3096 # ゖ
      KATAKANA_START = 0x30A1 # ァ
      KATAKANA_END   = 0x30F6 # ヶ
      KATA_OFFSET    = 0x60
      CHOUON         = "ー"

      SOKUON  = %w[っ ッ].freeze
      HATSUON = %w[ん ン].freeze
      SPECIAL_DEPENDENT = %w[っ ッ ん ン ー].freeze

      SMALL_ATTACH = %w[
        ゃ ゅ ょ ぁ ぃ ぅ ぇ ぉ ゎ
        ャ ュ ョ ァ ィ ゥ ェ ォ ヮ
      ].freeze

      DAKUTEN_BASE_HIRA = {
        "か" => "が", "き" => "ぎ", "く" => "ぐ", "け" => "げ", "こ" => "ご",
        "さ" => "ざ", "し" => "じ", "す" => "ず", "せ" => "ぜ", "そ" => "ぞ",
        "た" => "だ", "ち" => "ぢ", "つ" => "づ", "て" => "で", "と" => "ど",
        "は" => "ば", "ひ" => "び", "ふ" => "ぶ", "へ" => "べ", "ほ" => "ぼ",
        "う" => "ゔ"
      }.freeze

      HANDAKUTEN_BASE_HIRA = {
        "は" => "ぱ", "ひ" => "ぴ", "ふ" => "ぷ", "へ" => "ぺ", "ほ" => "ぽ"
      }.freeze

      BP_BASE_HIRA = {
        "ば" => "ぱ", "び" => "ぴ", "ぶ" => "ぷ", "べ" => "ぺ", "ぼ" => "ぽ"
      }.freeze

      def self.bidirectional(map)
        out = {}
        map.each do |k, v|
          out[k] = v
          out[v] = k
          hk = k.ord + KATA_OFFSET
          hv = v.ord + KATA_OFFSET
          kk = hk.chr(Encoding::UTF_8).freeze
          kv = hv.chr(Encoding::UTF_8).freeze
          out[kk] = kv
          out[kv] = kk
        end
        out.freeze
      end

      DAKUTEN_PAIRS    = bidirectional(DAKUTEN_BASE_HIRA)
      HANDAKUTEN_PAIRS = bidirectional(HANDAKUTEN_BASE_HIRA)
      BP_PAIRS         = bidirectional(BP_BASE_HIRA)

      DAKUTEN_CHARS    = DAKUTEN_BASE_HIRA.values.flat_map { |c| [c, (c.ord + KATA_OFFSET).chr(Encoding::UTF_8).freeze] }.freeze
      HANDAKUTEN_CHARS = HANDAKUTEN_BASE_HIRA.values.flat_map { |c| [c, (c.ord + KATA_OFFSET).chr(Encoding::UTF_8).freeze] }.freeze

      VOWEL_ROWS = {
        "あ" => %w[あ か が さ ざ た だ な は ば ぱ ま や ら わ ぁ ゃ ゎ ゕ].freeze,
        "い" => %w[い き ぎ し じ ち ぢ に ひ び ぴ み り ゐ ぃ].freeze,
        "う" => %w[う く ぐ す ず つ づ ぬ ふ ぶ ぷ む ゆ る ゔ ぅ ゅ].freeze,
        "え" => %w[え け げ せ ぜ て で ね へ べ ぺ め れ ゑ ぇ ゖ].freeze,
        "お" => %w[お こ ご そ ぞ と ど の ほ ぼ ぽ も よ ろ を ぉ ょ].freeze
      }.freeze

      VOWEL_BY_CHAR = VOWEL_ROWS.each_with_object({}) do |(vowel, chars), acc|
        chars.each { |ch| acc[ch] = vowel }
      end.freeze

      # Consonant group for shared-consonant similarity in weighted NW alignment.
      CONSONANT_BY_CHAR = {
        "あ" => "", "い" => "", "う" => "", "え" => "", "お" => "",
        "か" => "k", "き" => "k", "く" => "k", "け" => "k", "こ" => "k",
        "が" => "g", "ぎ" => "g", "ぐ" => "g", "げ" => "g", "ご" => "g",
        "さ" => "s", "し" => "sh", "す" => "s", "せ" => "s", "そ" => "s",
        "ざ" => "z", "じ" => "j", "ず" => "z", "ぜ" => "z", "ぞ" => "z",
        "た" => "t", "ち" => "ch", "つ" => "ts", "て" => "t", "と" => "t",
        "だ" => "d", "ぢ" => "j", "づ" => "z", "で" => "d", "ど" => "d",
        "な" => "n", "に" => "n", "ぬ" => "n", "ね" => "n", "の" => "n",
        "は" => "h", "ひ" => "h", "ふ" => "f", "へ" => "h", "ほ" => "h",
        "ば" => "b", "び" => "b", "ぶ" => "b", "べ" => "b", "ぼ" => "b",
        "ぱ" => "p", "ぴ" => "p", "ぷ" => "p", "ぺ" => "p", "ぽ" => "p",
        "ま" => "m", "み" => "m", "む" => "m", "め" => "m", "も" => "m",
        "や" => "y", "ゆ" => "y", "よ" => "y",
        "ら" => "r", "り" => "r", "る" => "r", "れ" => "r", "ろ" => "r",
        "わ" => "w", "ゐ" => "", "ゑ" => "", "を" => "",
        "ゔ" => "v",
        "ゕ" => "k", "ゖ" => "k"
      }.freeze

      # Allowed particle readings in hiragana
      PARTICLE_READINGS = {
        "は" => "わ",
        "へ" => "え",
        "を" => "お"
      }.freeze

      # Extra lengthening vowels allowed for a given preceding vowel
      LONG_VOWEL_FOLLOWERS = {
        "あ" => %w[あ ー].freeze,
        "い" => %w[い ー].freeze,
        "う" => %w[う ー].freeze,
        "え" => %w[え い ー].freeze,
        "お" => %w[お う ー].freeze
      }.freeze

      # Visual confusable pairs (symmetric lookup built below)
      VISUAL_GROUPS_HIRA = [
        %w[ぬ め],
        %w[わ れ ね],
        %w[る ろ],
        %w[は ほ],
        %w[ま も],
        %w[あ お],
        %w[さ き],
        %w[さ ち],
        %w[い り],
        %w[う ら],
        %w[く へ],
        %w[た な],
        %w[し つ],
        %w[ん そ],
        %w[す む],
        %w[て と],
        %w[の め],
        %w[に た],
        %w[み よ],
        %w[や せ]
      ].map(&:freeze).freeze

      VISUAL_GROUPS_KATA = [
        %w[シ ツ],
        %w[ソ ン],
        %w[シ ソ],
        %w[ツ ン],
        %w[ク ワ],
        %w[ウ フ],
        %w[ク ケ],
        %w[ク タ],
        %w[ワ フ],
        %w[コ ユ],
        %w[チ テ],
        %w[マ ム],
        %w[ノ メ],
        %w[ラ フ],
        %w[ネ ホ],
        %w[ア マ],
        %w[カ ヤ],
        %w[ロ コ],
        %w[エ ユ],
        %w[ス ヌ],
        %w[レ ル],
        %w[ニ ミ],
        %w[ナ メ],
        %w[サ セ],
        %w[オ ホ]
      ].map(&:freeze).freeze

      def self.build_symmetric_list_map(groups)
        map = Hash.new { |h, k| h[k] = [] }
        groups.each do |group|
          group.each do |a|
            group.each do |b|
              next if a == b

              map[a] << b unless map[a].include?(b)
            end
          end
        end
        map.transform_values(&:freeze).freeze
      end

      VISUAL_MAP_HIRA = build_symmetric_list_map(VISUAL_GROUPS_HIRA)
      VISUAL_MAP_KATA = build_symmetric_list_map(VISUAL_GROUPS_KATA)

      # Extra phonetic confusable groups (beyond voicing / handakuten / b-p)
      PHONETIC_EXTRA_HIRA = [
        %w[じ ぢ],
        %w[ず づ],
        %w[じゃ ぢゃ],
        %w[じゅ ぢゅ],
        %w[じょ ぢょ],
        %w[お を],
        %w[は わ],
        %w[へ え],
        %w[ふ う],
        %w[し ち],
        %w[え い],
        %w[お う]
      ].map(&:freeze).freeze

      PHONETIC_EXTRA_KATA = PHONETIC_EXTRA_HIRA.map do |group|
        group.map { |u| u.chars.map { |c| (c.ord + KATA_OFFSET).chr(Encoding::UTF_8) }.join.freeze }.freeze
      end.freeze

      PHONETIC_EXTRA_MAP_HIRA = build_symmetric_list_map(PHONETIC_EXTRA_HIRA)
      PHONETIC_EXTRA_MAP_KATA = build_symmetric_list_map(PHONETIC_EXTRA_KATA)

      # Fallback kana pools for distractor generation when word has few confusables
      FALLBACK_HIRA = %w[あ い う え お か き く け こ さ し す せ そ た ち つ て と な に ぬ ね の は ひ ふ へ ほ ま み む め も].freeze
      FALLBACK_KATA = FALLBACK_HIRA.map { |c| (c.ord + KATA_OFFSET).chr(Encoding::UTF_8).freeze }.freeze

      # Consonant rows eligible for inserting sokuon before them in distractors
      SOKUON_FOLLOW_HIRA = %w[か き く け こ さ し す せ そ た ち つ て と ぱ ぴ ぷ ぺ ぽ].freeze
      SOKUON_FOLLOW_KATA = SOKUON_FOLLOW_HIRA.map { |c| (c.ord + KATA_OFFSET).chr(Encoding::UTF_8).freeze }.freeze

      # POS pattern markers for morpheme-aware long-vowel detection
      GODAN_U_POS_PATTERNS = %w[v5u 五段-ワア行 五段・ワア行 五段・ワ行].freeze
      I_ADJ_POS_PATTERNS   = %w[adj-i adj-ix 形容詞].freeze

      def self.hiragana_char?(ch)
        return false unless ch && ch.length == 1

        cp = ch.ord
        cp >= HIRAGANA_START && cp <= HIRAGANA_END
      end

      def self.katakana_char?(ch)
        return false unless ch && ch.length == 1

        cp = ch.ord
        cp >= KATAKANA_START && cp <= KATAKANA_END
      end

      def self.kana_char?(ch)
        hiragana_char?(ch) || katakana_char?(ch) || ch == CHOUON
      end

      def self.to_hiragana(text)
        text.to_s.each_char.map do |ch|
          if katakana_char?(ch)
            (ch.ord - KATA_OFFSET).chr(Encoding::UTF_8)
          else
            ch
          end
        end.join
      end

      def self.to_katakana(text)
        text.to_s.each_char.map do |ch|
          if hiragana_char?(ch)
            (ch.ord + KATA_OFFSET).chr(Encoding::UTF_8)
          else
            ch
          end
        end.join
      end

      def self.units(text)
        result = []
        text.to_s.each_char do |ch|
          next unless kana_char?(ch)

          if SMALL_ATTACH.include?(ch) &&
             !result.empty? &&
             result.last.length == 1 &&
             !SPECIAL_DEPENDENT.include?(result.last) &&
             !SMALL_ATTACH.include?(result.last)
            result[-1] = "#{result.last}#{ch}"
          else
            result << ch
          end
        end
        result
      end

      def self.script_of(text)
        hira = 0
        kata = 0
        text.to_s.each_char do |ch|
          if hiragana_char?(ch)
            hira += 1
          elsif katakana_char?(ch)
            kata += 1
          end
        end
        return "mixed" if hira > 0 && kata > 0
        return "kata" if kata > 0

        "hira"
      end

      def self.vowel_of(unit)
        return nil if unit.nil? || unit.empty?

        h = to_hiragana(unit)
        return nil if SPECIAL_DEPENDENT.include?(h)

        if h.length >= 2
          last_ch = h[-1]
          return VOWEL_BY_CHAR[last_ch] if VOWEL_BY_CHAR.key?(last_ch)
        end
        VOWEL_BY_CHAR[h[0]]
      end

      def self.consonant_of(unit)
        h = to_hiragana(unit)
        return nil if h.empty? || SPECIAL_DEPENDENT.include?(h)

        CONSONANT_BY_CHAR[h[0]]
      end

      def self.map_unit_lead(unit, pair_table)
        return nil if unit.nil? || unit.empty?

        lead = unit[0]
        mapped = pair_table[lead]
        return nil unless mapped

        "#{mapped}#{unit[1..]}"
      end

      def self.voicing_pair_unit(unit)
        map_unit_lead(unit, DAKUTEN_PAIRS)
      end

      def self.handakuten_pair_unit(unit)
        map_unit_lead(unit, HANDAKUTEN_PAIRS)
      end

      def self.bp_pair_unit(unit)
        map_unit_lead(unit, BP_PAIRS)
      end

      def self.visual_confusable?(a, b)
        return false if a.nil? || b.nil? || a == b

        return true if VISUAL_MAP_KATA.key?(a) && VISUAL_MAP_KATA[a].include?(b)
        return true if VISUAL_MAP_HIRA.key?(a) && VISUAL_MAP_HIRA[a].include?(b)

        false
      end
    end
  end
end
