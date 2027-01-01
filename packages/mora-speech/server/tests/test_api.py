# SPDX-License-Identifier: MIT
"""Integration tests for the FastAPI mora-speech HTTP API."""

import io
import wave
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from mora_speech.main import create_app
from mora_speech.nlp import align_furigana, available_nlp_engines, render_ruby_html

FIXTURE_TSV = Path(__file__).parent / "fixtures" / "demo_accents.tsv"


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("MORA_ACCENT_DICT_PATH", str(FIXTURE_TSV))
    monkeypatch.setenv("MORA_TTS_CACHE_DIR", str(tmp_path / "tts_cache"))
    monkeypatch.setenv("MORA_NLP_ENGINE", "mock")
    monkeypatch.setenv("MORA_TTS_ENGINE", "mock")
    app = create_app()
    return TestClient(app)


def test_health_endpoint(client: TestClient):
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["version"] == "0.1.0"
    assert "mock" in data["nlp_engines"]["available"]
    assert data["accent_dict"]["loaded"] is True
    assert data["accent_dict"]["entry_count"] == 18
    assert data["tts"]["default_engine"] == "mock"


def test_furigana_alignment_and_html_escaping():
    spans = align_furigana("食べる", "たべる")
    assert [(s.surface, s.reading, s.is_kanji) for s in spans] == [
        ("食", "た", True),
        ("べる", "べる", False),
    ]
    assert render_ruby_html(spans) == "<ruby>食<rt>た</rt></ruby>べる"

    escaped = render_ruby_html(align_furigana("<日本語>", "にほんご"))
    assert escaped == "&lt;<ruby>日本語<rt>にほんご</rt></ruby>&gt;"
    assert "<script>" not in escaped

    emoji_spans = align_furigana("🎉食べる✨", "たべる")
    assert [(s.surface, s.reading, s.is_kanji) for s in emoji_spans] == [
        ("🎉", "🎉", False),
        ("食", "た", True),
        ("べる", "べる", False),
        ("✨", "✨", False),
    ]
    assert render_ruby_html(emoji_spans) == "🎉<ruby>食<rt>た</rt></ruby>べる✨"


def test_tokenize_mock_and_ruby_html(client: TestClient):
    resp = client.post(
        "/v1/tokenize",
        json={"text": "日本語を勉強します", "engine": "mock", "include_ruby_html": True},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["engine"] == "mock"
    assert len(data["tokens"]) >= 3
    assert data["tokens"][0]["surface"] == "日本語"
    assert data["tokens"][0]["reading"] == "にほんご"
    assert "<ruby>日本語<rt>にほんご</rt></ruby>" in data["ruby_html"]

    resp_no_ruby = client.post(
        "/v1/tokenize",
        json={"text": "雨", "engine": "mock", "include_ruby_html": False},
    )
    assert resp_no_ruby.status_code == 200
    assert resp_no_ruby.json()["ruby_html"] is None


@pytest.mark.skipif("sudachi" not in available_nlp_engines(), reason="sudachi extra not installed")
def test_tokenize_sudachi(client: TestClient):
    resp = client.post(
        "/v1/tokenize",
        json={"text": "日本語を勉強しています", "engine": "sudachi", "include_ruby_html": True},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["engine"] == "sudachi"
    assert len(data["tokens"]) >= 4
    assert data["tokens"][0]["surface"] == "日本語"
    assert data["tokens"][0]["reading"] == "にほんご"
    assert "<ruby>日本語<rt>にほんご</rt></ruby>" in data["ruby_html"]


def test_tokenize_validation_error(client: TestClient):
    resp = client.post("/v1/tokenize", json={"text": ""})
    assert resp.status_code == 422
    assert resp.json()["code"] == "validation_error"


def test_pitch_contour_byo_lookup_and_override(client: TestClient):
    resp = client.post(
        "/v1/pitch/contour",
        json={"reading": "はし", "surface": "箸", "theme": "dark"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["source"] == "dictionary"
    assert data["accent"] == 1
    assert data["pattern"] == "atamadaka"
    assert data["mora_count"] == 2
    assert data["svg"].startswith("<svg ")
    assert 'data-theme="dark"' in data["svg"]

    resp_override = client.post(
        "/v1/pitch/contour",
        json={"reading": "はし", "surface": "箸", "accent": 0, "particle": "が"},
    )
    assert resp_override.status_code == 200
    ov = resp_override.json()
    assert ov["source"] == "override"
    assert ov["accent"] == 0
    assert ov["pattern"] == "heiban"


def test_tts_mock_valid_wav_and_cache_hit_miss(client: TestClient):
    payload = {"text": "にほんご", "engine": "mock", "pitch_accent": 0, "normalize": False}
    first = client.post("/v1/tts", json=payload)
    assert first.status_code == 200
    assert first.headers["content-type"] == "audio/wav"
    assert first.headers["x-mora-cache"] == "miss"
    assert first.headers["x-mora-engine"] == "mock"
    assert len(first.headers["x-mora-cache-key"]) == 64

    wav_bytes = first.content
    assert wav_bytes[:4] == b"RIFF"
    assert wav_bytes[8:12] == b"WAVE"
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        assert wf.getnchannels() == 1
        assert wf.getsampwidth() == 2
        assert wf.getframerate() == 24000
        assert wf.getnframes() > 0

    second = client.post("/v1/tts", json=payload)
    assert second.status_code == 200
    assert second.headers["x-mora-cache"] == "hit"
    assert second.content == wav_bytes

    health = client.get("/health").json()
    assert health["tts"]["cache_entries"] == 1


def test_tts_unreachable_voicevox_returns_503(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("MORA_VOICEVOX_URL", "http://127.0.0.1:59999")
    resp = client.post("/v1/tts", json={"text": "あめ", "engine": "voicevox"})
    assert resp.status_code == 503
    assert resp.json()["code"] == "tts_unavailable"


def test_tts_normalize_returns_valid_wav(client: TestClient):
    resp = client.post(
        "/v1/tts",
        json={"text": "さくら", "engine": "mock", "pitch_accent": 0, "normalize": True},
    )
    assert resp.status_code == 200
    assert resp.content[:4] == b"RIFF"
    assert resp.content[8:12] == b"WAVE"
    with wave.open(io.BytesIO(resp.content), "rb") as wf:
        assert wf.getnchannels() == 1
        assert wf.getframerate() == 24000
        assert wf.getnframes() > 0


def test_unavailable_nlp_engine_returns_503(client: TestClient):
    available = available_nlp_engines()
    missing = next((e for e in ("ginza", "pyopenjtalk") if e not in available), None)
    if missing is None:
        pytest.skip("All optional NLP engines installed")
    resp = client.post("/v1/tokenize", json={"text": "あめ", "engine": missing})
    assert resp.status_code == 503
    assert resp.json()["code"] == "engine_unavailable"


def test_tokenize_mock_preserves_common_greeting(client: TestClient):
    resp = client.post("/v1/tokenize", json={"text": "こんにちは", "engine": "mock"})
    assert resp.status_code == 200
    tokens = resp.json()["tokens"]
    assert len(tokens) == 1
    assert tokens[0]["surface"] == "こんにちは"


def test_request_size_limits_and_whitespace_rejected(client: TestClient):
    assert client.post("/v1/tokenize", json={"text": "   "}).status_code == 422
    assert client.post("/v1/tokenize", json={"text": "あ" * 2001}).status_code == 422
    assert client.post("/v1/pitch/contour", json={"reading": " \t "}).status_code == 422
    assert client.post("/v1/pitch/contour", json={"reading": "あ" * 257}).status_code == 422
    assert client.post(
        "/v1/pitch/contour",
        json={"reading": "はし", "surface": "箸" * 257},
    ).status_code == 422
    assert client.post(
        "/v1/pitch/contour",
        json={"reading": "はし", "particle": "が" * 17},
    ).status_code == 422
    assert (
        client.post("/v1/pitch/contour", json={"reading": "はし", "accent": 201}).status_code == 422
    )
    assert client.post("/v1/tts", json={"text": "   "}).status_code == 422
    assert client.post("/v1/tts", json={"text": "あ" * 2001}).status_code == 422
    assert client.post("/v1/tts", json={"text": "あ", "pitch_accent": 201}).status_code == 422


def test_tts_non_numeric_speaker_returns_422(client: TestClient):
    resp = client.post(
        "/v1/tts",
        json={"text": "あめ", "engine": "voicevox", "speaker": "zundamon"},
    )
    assert resp.status_code == 422
    assert resp.json()["code"] == "validation_error"


def test_tts_mock_normalizes_speaker_in_cache_key_and_writes_atomically(
    client: TestClient,
    tmp_path: Path,
):
    first = client.post("/v1/tts", json={"text": "ねこ", "engine": "mock", "speaker": 1})
    second = client.post("/v1/tts", json={"text": "ねこ", "engine": "mock", "speaker": 99})
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.headers["x-mora-cache"] == "miss"
    assert second.headers["x-mora-cache"] == "hit"
    assert first.headers["x-mora-cache-key"] == second.headers["x-mora-cache-key"]
    cache_files = list((tmp_path / "tts_cache").iterdir())
    assert len(cache_files) == 1
    assert cache_files[0].suffix == ".wav"


def test_tts_invalid_backend_json_returns_503(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
):
    import httpx

    class FakeResponse:
        content = b""

        def raise_for_status(self) -> None:
            return None

        def json(self) -> object:
            raise ValueError("invalid json")

    class FakeClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def post(self, *_args, **_kwargs):
            return FakeResponse()

    monkeypatch.setattr(httpx, "Client", FakeClient)
    resp = client.post("/v1/tts", json={"text": "あめ", "engine": "voicevox", "speaker": 1})
    assert resp.status_code == 503
    assert resp.json()["code"] == "tts_unavailable"


def test_cors_expose_headers(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("MORA_CORS_ORIGINS", "http://localhost:3000")
    monkeypatch.setenv("MORA_TTS_CACHE_DIR", str(tmp_path / "tts_cache"))
    monkeypatch.setenv("MORA_NLP_ENGINE", "mock")
    monkeypatch.setenv("MORA_TTS_ENGINE", "mock")
    monkeypatch.delenv("MORA_ACCENT_DICT_PATH", raising=False)
    app = create_app()
    cors_client = TestClient(app)
    resp = cors_client.post(
        "/v1/tts",
        json={"text": "あめ", "engine": "mock"},
        headers={"Origin": "http://localhost:3000"},
    )
    assert resp.status_code == 200
    exposed = {
        h.strip().lower()
        for h in resp.headers.get("access-control-expose-headers", "").split(",")
        if h.strip()
    }
    assert {"x-mora-cache", "x-mora-engine", "x-mora-cache-key"}.issubset(exposed)


def test_health_degraded_on_missing_dict_and_engine_mismatch(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    missing_path = tmp_path / "secret_dir" / "missing.tsv"
    monkeypatch.setenv("MORA_ACCENT_DICT_PATH", str(missing_path))
    monkeypatch.setenv("MORA_NLP_ENGINE", "nonexistent_engine")
    monkeypatch.setenv("MORA_TTS_ENGINE", "mock")
    app = create_app()
    c = TestClient(app)
    data = c.get("/health").json()
    assert data["status"] == "degraded"
    assert data["accent_dict"]["loaded"] is False
    assert data["accent_dict"]["path"] == "missing.tsv"
    assert "secret_dir" not in data["accent_dict"]["path"]
    assert "secret_dir" not in (data["accent_dict"]["error"] or "")
    # /health default matches what /v1/tokenize uses when engine is omitted
    tok = c.post("/v1/tokenize", json={"text": "こんにちは"})
    assert tok.status_code == 200
    assert tok.json()["engine"] == data["nlp_engines"]["default"]


def test_openapi_has_nested_health_models(client: TestClient):
    schema = client.get("/openapi.json").json()
    schemas = schema["components"]["schemas"]
    assert "NlpEnginesHealth" in schemas
    assert "AccentDictHealth" in schemas
    assert "TtsHealth" in schemas
    assert schemas["TokenizeRequest"]["properties"]["text"]["maxLength"] == 2000
