# frozen_string_literal: true
# SPDX-License-Identifier: MIT

require_relative "lib/mora/speech/version"

Gem::Specification.new do |spec|
  spec.name = "mora-speech"
  spec.version = Mora::Speech::VERSION
  spec.authors = ["Quintin Adam"]
  spec.summary = "Zero-dependency Ruby client SDK for the mora-speech HTTP API."
  spec.description = "Lightweight stdlib Net::HTTP client for Japanese tokenization, furigana, pitch-accent SVG contours, and cached TTS synthesis."
  spec.homepage = "https://github.com/QuintinAdam/mora"
  spec.license = "MIT"
  spec.required_ruby_version = ">= 3.2.0"

  spec.metadata["homepage_uri"] = spec.homepage
  spec.metadata["source_code_uri"] = "#{spec.homepage}/tree/main/packages/mora-speech/ruby"

  spec.files = Dir.glob("lib/**/*.rb")
  spec.require_paths = ["lib"]
end
