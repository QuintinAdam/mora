# frozen_string_literal: true
# SPDX-License-Identifier: MIT

require "json"
require "minitest/autorun"
require "socket"
require "mora-speech"

class MoraSpeechClientTest < Minitest::Test
  def setup
    @requests = []
    @handler = nil
    @server = TCPServer.new("127.0.0.1", 0)
    @port = @server.addr[1]
    @running = true
    @thread = Thread.new do
      while @running
        begin
          socket = @server.accept
        rescue IOError, Errno::EBADF
          break
        end
        handle_connection(socket)
      end
    end
    @client = Mora::Speech::Client.new(base_url: "http://127.0.0.1:#{@port}")
  end

  def teardown
    @running = false
    @server.close unless @server.closed?
    @thread.join(2)
  end

  def handle_connection(socket)
    request_line = socket.gets
    return socket.close unless request_line

    method, path, = request_line.strip.split(" ", 3)
    headers = {}
    while (line = socket.gets)
      break if line == "\r\n" || line == "\n"
      key, value = line.split(":", 2)
      headers[key.strip.downcase] = value.strip if key && value
    end
    length = headers.fetch("content-length", "0").to_i
    body = length.positive? ? socket.read(length) : ""
    parsed_body = body.empty? ? nil : JSON.parse(body)
    @requests << { method: method, path: path, headers: headers, body: parsed_body }

    status, resp_headers, resp_body = @handler.call(method, path, parsed_body)
    resp_body = resp_body.b
    reason = { 200 => "OK", 404 => "Not Found", 422 => "Unprocessable Entity", 503 => "Service Unavailable" }.fetch(status, "Error")

    socket.write("HTTP/1.1 #{status} #{reason}\r\n")
    resp_headers.each { |k, v| socket.write("#{k}: #{v}\r\n") }
    socket.write("Content-Length: #{resp_body.bytesize}\r\n")
    socket.write("Connection: close\r\n\r\n")
    socket.write(resp_body)
  rescue Errno::EPIPE, Errno::ECONNRESET, IOError
    # Expected when a client disconnects early (e.g. read-timeout test).
  ensure
    socket.close if socket && !socket.closed?
  end

  def test_health
    @handler = lambda do |_method, _path, _body|
      payload = { "status" => "ok", "version" => "0.1.0" }
      [200, { "Content-Type" => "application/json" }, JSON.generate(payload)]
    end

    result = @client.health
    assert_equal "ok", result["status"]
    assert_equal "GET", @requests.first[:method]
    assert_equal "/health", @requests.first[:path]
  end

  def test_tokenize
    @handler = lambda do |_method, _path, _body|
      payload = {
        "text" => "日本語",
        "engine" => "mock",
        "tokens" => [{ "surface" => "日本語", "lemma" => "日本語", "reading" => "にほんご", "pos" => ["名詞"], "is_oov" => false, "bunsetsu_index" => nil }],
        "furigana" => [{ "surface" => "日本語", "reading" => "にほんご", "is_kanji" => true }],
        "ruby_html" => "<ruby>日本語<rt>にほんご</rt></ruby>"
      }
      [200, { "Content-Type" => "application/json" }, JSON.generate(payload)]
    end

    result = @client.tokenize("日本語", engine: "mock", include_ruby_html: true)
    assert_equal "mock", result["engine"]
    assert_equal "<ruby>日本語<rt>にほんご</rt></ruby>", result["ruby_html"]
    assert_equal "/v1/tokenize", @requests.first[:path]
    assert_equal({ "text" => "日本語", "engine" => "mock", "include_ruby_html" => true }, @requests.first[:body])
  end

  def test_pitch_contour
    @handler = lambda do |_method, _path, _body|
      payload = {
        "surface" => "箸",
        "reading" => "はし",
        "pattern" => "atamadaka",
        "accent" => 1,
        "svg" => "<svg role=\"img\"></svg>"
      }
      [200, { "Content-Type" => "application/json" }, JSON.generate(payload)]
    end

    result = @client.pitch_contour(reading: "はし", surface: "箸", accent: 1, particle: "が", theme: "dark")
    assert_equal "atamadaka", result["pattern"]
    assert_equal "/v1/pitch/contour", @requests.first[:path]
    assert_equal "dark", @requests.first[:body]["theme"]
    assert_equal 1, @requests.first[:body]["accent"]
  end

  def test_tts_returns_audio_bytes_and_metadata
    fake_wav = "RIFF\x24\x00\x00\x00WAVEfmt ".b
    @handler = lambda do |_method, _path, _body|
      [
        200,
        {
          "Content-Type" => "audio/wav",
          "X-Mora-Cache" => "hit",
          "X-Mora-Engine" => "mock",
          "X-Mora-Cache-Key" => "abc123"
        },
        fake_wav
      ]
    end

    result = @client.tts("にほんご", engine: "mock", speaker: 1, pitch_accent: 0, normalize: true)
    assert_instance_of Mora::Speech::AudioResult, result
    assert_equal fake_wav, result.bytes
    assert_equal "hit", result.cache_status
    assert_equal "audio/wav", result.content_type
    assert_equal "mock", result.engine
    assert_equal "abc123", result.cache_key
    assert_equal true, @requests.first[:body]["normalize"]
  end

  def test_error_mapping
    @handler = lambda do |_method, _path, _body|
      [422, { "Content-Type" => "application/json" }, JSON.generate({ "detail" => "empty text", "code" => "validation_error" })]
    end
    err = assert_raises(Mora::Speech::ValidationError) { @client.tokenize("") }
    assert_equal 422, err.status
    assert_equal "validation_error", err.code

    @handler = lambda do |_method, _path, _body|
      [404, { "Content-Type" => "application/json" }, JSON.generate({ "detail" => "not found", "code" => "not_found" })]
    end
    assert_raises(Mora::Speech::NotFoundError) { @client.pitch_contour(reading: "x") }

    @handler = lambda do |_method, _path, _body|
      [503, { "Content-Type" => "application/json" }, JSON.generate({ "detail" => "offline", "code" => "tts_unavailable" })]
    end
    assert_raises(Mora::Speech::ServiceUnavailableError) { @client.tts("あ", engine: "voicevox") }

    @handler = lambda do |_method, _path, _body|
      [500, { "Content-Type" => "application/json" }, JSON.generate({ "detail" => "boom", "code" => "internal_error" })]
    end
    err500 = assert_raises(Mora::Speech::APIError) { @client.health }
    assert_instance_of Mora::Speech::APIError, err500
    assert_equal 500, err500.status

    @handler = lambda do |_method, _path, _body|
      [502, { "Content-Type" => "text/plain" }, "Bad Gateway"]
    end
    err502 = assert_raises(Mora::Speech::APIError) { @client.health }
    assert_equal 502, err502.status
    assert_includes err502.message, "Bad Gateway"
    assert_nil err502.code

    @handler = lambda do |_method, _path, _body|
      [200, { "Content-Type" => "application/json" }, "{not json"]
    end
    err_json = assert_raises(Mora::Speech::APIError) { @client.health }
    assert_includes err_json.message, "Invalid JSON"
  end

  def test_trailing_slash_and_base_path
    @handler = lambda do |_method, _path, _body|
      [200, { "Content-Type" => "application/json" }, JSON.generate({ "status" => "ok" })]
    end

    slash_client = Mora::Speech::Client.new(base_url: "http://127.0.0.1:#{@port}/")
    assert_equal "ok", slash_client.health["status"]
    assert_equal "/health", @requests.last[:path]

    prefixed_client = Mora::Speech::Client.new(base_url: "http://127.0.0.1:#{@port}/api/")
    assert_equal "ok", prefixed_client.health["status"]
    assert_equal "/api/health", @requests.last[:path]
  end

  def test_connection_error_timeout_and_invalid_scheme
    closed_server = TCPServer.new("127.0.0.1", 0)
    closed_port = closed_server.addr[1]
    closed_server.close
    dead_client = Mora::Speech::Client.new(base_url: "http://127.0.0.1:#{closed_port}", open_timeout: 1, read_timeout: 1)
    assert_raises(Mora::Speech::ConnectionError) { dead_client.health }

    @handler = lambda do |_method, _path, _body|
      sleep 0.25
      [200, { "Content-Type" => "application/json" }, "{}"]
    end
    slow_client = Mora::Speech::Client.new(base_url: "http://127.0.0.1:#{@port}", open_timeout: 1, read_timeout: 0.05)
    assert_raises(Mora::Speech::ConnectionError) { slow_client.health }

    ftp_client = Mora::Speech::Client.new(base_url: "ftp://example.com")
    assert_raises(ArgumentError) { ftp_client.health }
  end
end
