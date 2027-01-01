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
    assert "&lt;" in escaped and "<script>" not in escaped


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
