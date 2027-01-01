# frozen_string_literal: true
# SPDX-License-Identifier: MIT

require "json"
require "net/http"
require "openssl"
require "uri"

module Mora
  module Speech
    AudioResult = Data.define(:bytes, :cache_status, :content_type, :engine, :cache_key)

    class Client
      DEFAULT_BASE_URL = "http://localhost:8000"
      DEFAULT_OPEN_TIMEOUT = 5
      DEFAULT_READ_TIMEOUT = 30

      attr_reader :base_url, :open_timeout, :read_timeout

      def initialize(
        base_url: DEFAULT_BASE_URL,
        open_timeout: DEFAULT_OPEN_TIMEOUT,
        read_timeout: DEFAULT_READ_TIMEOUT
      )
        @base_url = base_url.to_s.sub(%r{/+\z}, "")
        @open_timeout = open_timeout
        @read_timeout = read_timeout
      end

      def health
        response = perform_get("/health")
        parse_json(response)
      end

      def tokenize(text, engine: nil, include_ruby_html: true)
        payload = {
          text: text,
          include_ruby_html: include_ruby_html
        }
        payload[:engine] = engine unless engine.nil?
        response = perform_post_json("/v1/tokenize", payload)
        parse_json(response)
      end

      def pitch_contour(reading:, surface: nil, accent: nil, particle: "が", theme: "light")
        payload = {
          reading: reading,
          particle: particle,
          theme: theme
        }
        payload[:surface] = surface unless surface.nil?
        payload[:accent] = accent unless accent.nil?
        response = perform_post_json("/v1/pitch/contour", payload)
        parse_json(response)
      end

      def tts(text, engine: nil, speaker: nil, pitch_accent: nil, normalize: false)
        payload = {
          text: text,
          normalize: normalize
        }
        payload[:engine] = engine unless engine.nil?
        payload[:speaker] = speaker unless speaker.nil?
        payload[:pitch_accent] = pitch_accent unless pitch_accent.nil?

        response = perform_post_json("/v1/tts", payload)
        AudioResult.new(
          bytes: response.body.to_s.b,
          cache_status: response["x-mora-cache"],
          content_type: response["content-type"],
          engine: response["x-mora-engine"],
          cache_key: response["x-mora-cache-key"]
        )
      end

      private

      def build_uri(path)
        normalized_path = path.start_with?("/") ? path : "/#{path}"
        uri = URI.parse("#{@base_url}#{normalized_path}")
        unless %w[http https].include?(uri.scheme) && uri.host && !uri.host.empty?
          raise ArgumentError, "mora-speech base_url must use http or https with a valid host: #{@base_url.inspect}"
        end

        uri
      rescue URI::InvalidURIError => e
        raise ArgumentError, "Invalid mora-speech base_url #{@base_url.inspect}: #{e.message}"
      end

      def perform_get(path)
        uri = build_uri(path)
        request = Net::HTTP::Get.new(uri)
        request["Accept"] = "application/json"
        execute(uri, request)
      end

      def perform_post_json(path, payload)
        uri = build_uri(path)
        request = Net::HTTP::Post.new(uri)
        request["Content-Type"] = "application/json"
        request["Accept"] = "application/json, audio/wav"
        request.body = JSON.generate(payload)
        execute(uri, request)
      end

      def execute(uri, request)
        http = Net::HTTP.new(uri.host, uri.port)
        http.use_ssl = (uri.scheme == "https")
        http.open_timeout = @open_timeout
        http.read_timeout = @read_timeout

        response = http.request(request)
        handle_response_errors!(response)
        response
      rescue SystemCallError, SocketError, IOError, Timeout::Error, Net::HTTPError, OpenSSL::SSL::SSLError => e
        raise ConnectionError, "Failed to reach mora-speech at #{uri}: #{e.message}"
      end

      def handle_response_errors!(response)
        status = response.code.to_i
        return if status.between?(200, 299)

        detail = response.body.to_s
        code = nil
        begin
          parsed = JSON.parse(detail)
          if parsed.is_a?(Hash)
            detail = parsed["detail"].to_s if parsed.key?("detail")
            code = parsed["code"]
          end
        rescue JSON::ParserError
          # Leave raw body as error detail.
        end

        error_class = case status
                      when 404 then NotFoundError
                      when 422 then ValidationError
                      when 503 then ServiceUnavailableError
                      else APIError
                      end

        raise error_class.new(
          "mora-speech HTTP #{status}: #{detail}",
          status: status,
          code: code,
          body: response.body
        )
      end

      def parse_json(response)
        JSON.parse(response.body.to_s)
      rescue JSON::ParserError => e
        raise APIError.new(
          "Invalid JSON response from mora-speech: #{e.message}",
          status: response.code.to_i,
          body: response.body
        )
      end
    end
  end
end
