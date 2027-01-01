# frozen_string_literal: true
# SPDX-License-Identifier: MIT

require "socket"
require "timeout"
require "stringio"

# Background job that enriches a Japanese flashcard with:
#   1. Character-aligned furigana spans (from POST /v1/tokenize)
#   2. Accessible inline SVG pitch-accent diagram (from POST /v1/pitch/contour)
#   3. Cached pronunciation audio blob (from POST /v1/tts)
#
# Sidecar downtime is handled gracefully with structured logging so card creation
# and imports never fail hard when the optional mora-speech container is stopped.
class EnrichJapaneseCardJob < ApplicationJob
  queue_as :default

  SIDECAR_ERRORS = [
    Errno::ECONNREFUSED,
    Errno::EHOSTUNREACH,
    Errno::ECONNRESET,
    Errno::ETIMEDOUT,
    SocketError,
    Timeout::Error,
    (Mora::Speech::ConnectionError if defined?(Mora::Speech::ConnectionError)),
    (Mora::Speech::ServiceUnavailableError if defined?(Mora::Speech::ServiceUnavailableError))
  ].compact.freeze

  # Uncomment to automatically retry with backoff when the sidecar restarts:
  # retry_on(*SIDECAR_ERRORS, wait: :polynomially_longer, attempts: 3)

  def perform(card_id, client: MoraConfig.speech_client)
    card = Card.find_by(id: card_id)
    unless card
      log_event(:warn, "mora.enrich.skipped", card_id: card_id, reason: "card_not_found")
      return
    end

    surface = card.surface.to_s.strip
    reading = card.respond_to?(:reading) ? card.reading.to_s.strip : ""
    if surface.empty?
      log_event(:warn, "mora.enrich.skipped", card_id: card.id, reason: "blank_surface")
      return
    end

    attributes = {}

    if (tokens = safe_call("tokenize", card.id) { client.tokenize(surface) })
      attributes[:furigana_json] = extract_furigana(tokens) if card.respond_to?(:furigana_json=)
    end

    pitch_reading = reading.empty? ? nil : reading
    if pitch_reading && (pitch = safe_call("pitch_contour", card.id) { client.pitch_contour(reading: pitch_reading, surface: surface) })
      attributes[:pitch_svg] = fetch_key(pitch, :svg) if card.respond_to?(:pitch_svg=)
      attributes[:pitch_class] = fetch_key(pitch, :pattern) if card.respond_to?(:pitch_class=)
      attributes[:pitch_nucleus] = fetch_key(pitch, :accent) if card.respond_to?(:pitch_nucleus=)
    end

    tts_text = pitch_reading || surface
    tts_kwargs = {}
    tts_kwargs[:engine] = MoraConfig.tts_backend if MoraConfig.tts_backend
    if (audio = safe_call("tts", card.id) { client.tts(tts_text, **tts_kwargs) })
      attach_audio(card, audio)
    end

    compact_attrs = attributes.compact
    card.update!(compact_attrs) if compact_attrs.any?

    log_event(
      :info,
      "mora.enrich.completed",
      card_id: card.id,
      updated_fields: compact_attrs.keys.map(&:to_s)
    )
  end

  private

  def safe_call(endpoint, card_id)
    yield
  rescue *SIDECAR_ERRORS => e
    log_event(
      :warn,
      "mora.enrich.sidecar_unavailable",
      card_id: card_id,
      endpoint: endpoint,
      error_class: e.class.name,
      error_message: e.message
    )
    nil
  rescue StandardError => e
    if defined?(Mora::Speech::ValidationError) && e.is_a?(Mora::Speech::ValidationError)
      raise
    end

    if defined?(Mora::Speech::Error) && e.is_a?(Mora::Speech::Error)
      log_event(
        :warn,
        "mora.enrich.sidecar_error",
        card_id: card_id,
        endpoint: endpoint,
        error_class: e.class.name,
        error_message: e.message
      )
      return nil
    end

    raise
  end

  def extract_furigana(response)
    fetch_key(response, :furigana) || fetch_key(response, :spans) || fetch_key(response, :tokens) || []
  end

  def attach_audio(card, audio)
    return unless card.respond_to?(:audio) && card.audio.respond_to?(:attach)

    bytes = audio.respond_to?(:bytes) ? audio.bytes : nil
    return if bytes.nil? || bytes.empty?

    content_type = (audio.respond_to?(:content_type) && audio.content_type) || "audio/wav"
    extension = content_type.include?("mpeg") ? "mp3" : "wav"

    card.audio.attach(
      io: StringIO.new(bytes),
      filename: "card-#{card.id}.#{extension}",
      content_type: content_type
    )
  end

  def fetch_key(payload, key)
    return nil unless payload.is_a?(Hash)

    payload.key?(key) ? payload[key] : payload[key.to_s]
  end

  def log_event(level, event, **fields)
    payload = { event: event }.merge(fields)
    logger.public_send(level, payload.map { |k, v| "#{k}=#{v.inspect}" }.join(" "))
  end
end
