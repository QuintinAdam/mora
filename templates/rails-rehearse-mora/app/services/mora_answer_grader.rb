# frozen_string_literal: true
# SPDX-License-Identifier: MIT

require "mora/kana"

# Grades a learner's kana answer against an expected reading using Mora::Kana.diff,
# classifies exact mistake kinds, suggests an FSRS-6 rating (:again, :hard, :good, :easy),
# and returns structured JSON-ready data alongside accessible diff HTML.
#
# Compatible with `rehearse-rails` or any FSRS-6 scheduler accepting standard 4-button ratings.
class MoraAnswerGrader
  DEFAULT_EASY_THRESHOLD_MS = 3_000
  HARD_MAX_ERROR_RATE = 0.34

  # Single-mora phonetic/orthographic slips that learners typically recognize as a near-miss
  # rather than a total lapse. Tune this list to match your curriculum strictness.
  MINOR_MISTAKE_KINDS = %w[
    voicing
    handakuten
    bp_confusion
    vowel_length_shortened
    vowel_length_added
    vowel_length_confused
    sokuon_dropped
    sokuon_added
    hatsuon_dropped
    hatsuon_added
    visual_confusable
    particle_misread
  ].freeze

  # Human-readable feedback messages keyed by Mora::Kana.diff mistake kind.
  KIND_LABELS = {
    "voicing" => "Voicing (dakuten ゛) mismatch",
    "handakuten" => "Handakuten (゜) mismatch",
    "bp_confusion" => "b/p (゛ vs ゜) confusion",
    "vowel_length_shortened" => "Long vowel shortened",
    "vowel_length_added" => "Extra long vowel added",
    "vowel_length_confused" => "Long vowel spelling mismatch",
    "sokuon_dropped" => "Missing small tsu (っ)",
    "sokuon_added" => "Extra small tsu (っ)",
    "hatsuon_dropped" => "Missing nasal n (ん)",
    "hatsuon_added" => "Extra nasal n (ん)",
    "particle_dropped" => "Missing particle",
    "particle_misread" => "Particle reading mismatch",
    "visual_confusable" => "Visually similar kana confused",
    "substitution" => "Incorrect mora",
    "mora_dropped" => "Missing mora",
    "mora_added" => "Extra mora"
  }.freeze

  def self.call(expected:, actual:, particles: [], allow_long_vowel_variants: true, elapsed_ms: nil, easy_threshold_ms: DEFAULT_EASY_THRESHOLD_MS)
    new(
      expected: expected,
      actual: actual,
      particles: particles,
      allow_long_vowel_variants: allow_long_vowel_variants,
      elapsed_ms: elapsed_ms,
      easy_threshold_ms: easy_threshold_ms
    ).call
  end

  def initialize(expected:, actual:, particles: [], allow_long_vowel_variants: true, elapsed_ms: nil, easy_threshold_ms: DEFAULT_EASY_THRESHOLD_MS)
    @expected = expected.to_s.strip
    @actual = actual.to_s.strip
    @particles = Array(particles)
    @allow_long_vowel_variants = allow_long_vowel_variants
    @elapsed_ms = elapsed_ms
    @easy_threshold_ms = easy_threshold_ms
  end

  def call
    diff = Mora::Kana.diff(
      @expected,
      @actual,
      particles: @particles,
      allow_long_vowel_variants: @allow_long_vowel_variants
    )

    counts = normalize_counts(diff.counts_by_kind)
    rating = suggest_rating(diff: diff, counts: counts)
    mistake_kinds = counts.keys

    {
      expected: @expected,
      actual: @actual,
      match: diff.match?,
      mora_error_rate: diff.mora_error_rate.round(4),
      suggested_rating: rating,
      counts_by_kind: counts,
      mistake_kinds: mistake_kinds,
      feedback_labels: mistake_kinds.map { |kind| KIND_LABELS.fetch(kind, kind.tr("_", " ").capitalize) },
      ops: diff.ops,
      html: diff.to_html
    }
  end

  private

  def normalize_counts(raw_counts)
    return {} unless raw_counts.respond_to?(:each_with_object)

    raw_counts.each_with_object({}) do |(kind, count), acc|
      numeric = count.to_i
      acc[kind.to_s] = numeric if numeric.positive?
    end
  end

  def suggest_rating(diff:, counts:)
    if diff.match?
      fast_recall = @elapsed_ms && @elapsed_ms.positive? && @elapsed_ms <= @easy_threshold_ms
      return fast_recall ? :easy : :good
    end

    total_errors = counts.values.sum
    minor_only = counts.keys.all? { |kind| MINOR_MISTAKE_KINDS.include?(kind) }

    if total_errors == 1 && minor_only && diff.mora_error_rate <= HARD_MAX_ERROR_RATE
      :hard
    else
      :again
    end
  end
end
