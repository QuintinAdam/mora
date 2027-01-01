# frozen_string_literal: true
# SPDX-License-Identifier: MIT

require "mora/kana"

# Generates plausible multiple-choice quiz distractors dynamically from visual,
# voicing, vowel-length, and sokuon confusables using Mora::Kana.distractors.
# Avoids maintaining brittle, hardcoded distractor lists.
class MoraDistractorSeeder
  DEFAULT_COUNT = 3

  def self.call(reading:, count: DEFAULT_COUNT, seed: nil)
    new(reading: reading, count: count, seed: seed).call
  end

  # Returns a deterministically shuffled array of multiple-choice option hashes
  # containing the target reading plus `count` plausible distractors.
  def self.choices(reading:, count: DEFAULT_COUNT, seed: nil)
    new(reading: reading, count: count, seed: seed).choices
  end

  def initialize(reading:, count: DEFAULT_COUNT, seed: nil)
    @reading = reading.to_s.strip
    @count = Integer(count)
    @seed = seed
  end

  def call
    return [] if @reading.empty? || @count <= 0

    normalized_seed = @seed.nil? ? nil : normalize_seed(@seed)
    candidates = Mora::Kana.distractors(@reading, count: @count, seed: normalized_seed)
    Array(candidates)
      .map(&:to_s)
      .reject { |item| item.empty? || item == @reading }
      .uniq
      .first(@count)
  end

  def choices
    return [] if @reading.empty?

    options = [{ value: @reading, correct: true }]
    call.each do |distractor|
      options << { value: distractor, correct: false }
    end

    rng = @seed.nil? ? Random.new : Random.new(normalize_seed(@seed))
    options.shuffle(random: rng)
  end

  private

  def normalize_seed(seed)
    seed.is_a?(Integer) ? seed : seed.to_s.bytes.reduce(0) { |acc, byte| (acc * 31 + byte) & 0x7fffffff }
  end
end
