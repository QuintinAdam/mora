# SPDX-License-Identifier: MIT
# frozen_string_literal: true

require_relative "lib/mora/kana/version"

Gem::Specification.new do |spec|
  spec.name = "mora-kana"
  spec.version = Mora::Kana::VERSION
  spec.authors = ["Quintin Adam"]
  spec.email = ["quintin@users.noreply.github.com"]

  spec.summary = "Zero-dependency Japanese kana segmentation, Hepburn romaji, learner diffing, and confusables."
  spec.description = <<~DESC
    Mora::Kana provides mora-level Japanese kana segmentation (including modern
    katakana loanword digraphs), script conversion, Modified Hepburn romaji,
    long-vowel detection with morpheme/POS awareness, weighted Needleman-Wunsch
    learner diffing with accessible HTML output, and deterministic confusable
    distractor generation.
  DESC
  spec.homepage = "https://github.com/QuintinAdam/mora"
  spec.license = "MIT"
  spec.required_ruby_version = ">= 3.2.0"

  spec.metadata["homepage_uri"] = spec.homepage
  spec.metadata["source_code_uri"] = "#{spec.homepage}/tree/main/packages/mora-kana/ruby"
  spec.metadata["bug_tracker_uri"] = "#{spec.homepage}/issues"
  spec.metadata["documentation_uri"] = "#{spec.homepage}/blob/main/packages/mora-kana/ruby/README.md"
  spec.metadata["changelog_uri"] = "#{spec.homepage}/blob/main/CHANGELOG.md"
  spec.metadata["rubygems_mfa_required"] = "true"

  spec.files = Dir.glob("lib/**/*.rb") + ["LICENSE", "README.md"].select { |f| File.exist?(f) }
  spec.require_paths = ["lib"]
end
