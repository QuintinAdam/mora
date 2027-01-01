# frozen_string_literal: true
# SPDX-License-Identifier: MIT

# Configuration wrapper for the Mora Speech sidecar client.
#
# Environment variables:
#   MORA_SPEECH_URL         Base URL of the FastAPI sidecar (default: "http://localhost:8000")
#   MORA_SPEECH_TIMEOUT     Read/open timeout in seconds (default: 10)
#   MORA_SPEECH_TTS_BACKEND Optional default TTS backend: "mock", "voicevox", or "aivisspeech"
#
# Usage:
#   client = MoraConfig.speech_client
#   client.health
#   client.tokenize("箸で食べる")
module MoraConfig
  DEFAULT_URL = "http://localhost:8000"
  DEFAULT_TIMEOUT = 10

  class << self
    attr_writer :speech_url, :timeout, :tts_backend, :speech_client

    def speech_url
      @speech_url ||= ENV.fetch("MORA_SPEECH_URL", DEFAULT_URL)
    end

    def timeout
      @timeout ||= Integer(ENV.fetch("MORA_SPEECH_TIMEOUT", DEFAULT_TIMEOUT.to_s), 10)
    end

    def tts_backend
      return @tts_backend if defined?(@tts_backend) && !@tts_backend.nil?

      raw = ENV["MORA_SPEECH_TTS_BACKEND"].to_s.strip
      @tts_backend = raw.empty? ? nil : raw
    end

    def speech_client
      @speech_client ||= build_speech_client
    end

    def build_speech_client(base_url: speech_url, open_timeout: timeout, read_timeout: timeout)
      Mora::Speech::Client.new(
        base_url: base_url,
        open_timeout: open_timeout,
        read_timeout: read_timeout
      )
    end

    def reset!
      @speech_url = nil
      @timeout = nil
      @tts_backend = nil
      @speech_client = nil
    end
  end
end

if defined?(Mora::Speech::Client)
  MoraConfig.speech_client = MoraConfig.build_speech_client
end
