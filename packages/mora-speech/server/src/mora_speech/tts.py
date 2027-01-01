# SPDX-License-Identifier: MIT
"""Unified TTS adapter with content-addressed caching and optional ffmpeg loudnorm.

Backends:
- ``mock``: deterministic pure-Python 16-bit mono 24 kHz PCM WAV synthesizer
  producing soft-envelope tones contoured to the mora count and pitch accent.
- ``voicevox``: local VOICEVOX Engine HTTP API adapter (``MORA_VOICEVOX_URL``)
- ``aivisspeech``: local AivisSpeech Engine HTTP API adapter (``MORA_AIVISSPEECH_URL``)
"""

from __future__ import annotations

import hashlib
import io
import math
import os
import shutil
import struct
import subprocess
import tempfile
import wave
from dataclasses import dataclass
from pathlib import Path

import httpx

from mora_speech.kana import segment_morae, to_hiragana
from mora_speech.pitch_svg import build_pitch_steps

SUPPORTED_TTS_ENGINES = ("mock", "voicevox", "aivisspeech")
MOCK_SAMPLE_RATE = 24000
MORA_DURATION_SEC = 0.14
LEAD_TAIL_SEC = 0.06


class TtsUnavailableError(RuntimeError):
    """Raised when a TTS backend is unsupported or unreachable."""


@dataclass(frozen=True, slots=True)
class TtsResult:
    audio_bytes: bytes
    content_type: str
    engine: str
    cache_status: str  # "hit" | "miss"
    cache_key: str


def cache_entry_count(cache_dir: str | Path | None) -> int:
    if not cache_dir:
        return 0
    path = Path(cache_dir)
    if not path.exists():
        return 0
    return sum(1 for entry in path.glob("*.wav") if entry.is_file())


def compute_cache_key(
    text: str,
    engine: str,
    speaker: int | str | None,
    pitch_accent: int | None,
    normalize: bool,
) -> str:
    spk = speaker if speaker is not None else ""
    acc = pitch_accent if pitch_accent is not None else ""
    payload = f"v1|{engine}|{spk}|{acc}|{int(normalize)}|{text}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def synthesize_mock_wav(
    text: str,
    pitch_accent: int | None = None,
    sample_rate: int = MOCK_SAMPLE_RATE,
) -> bytes:
    """Synthesize a clean, playable 16-bit mono PCM WAV contoured to morae & pitch."""
    reading = to_hiragana(text.strip())
    morae = segment_morae(reading)
    if not morae:
        morae = ["あ"]

    _, _, steps = build_pitch_steps(reading, pitch_accent, particle="")
    levels = [step.level for step in steps] if steps else ["L"] * len(morae)

    # Gentle speech-like fundamental frequencies (Hz) for L vs H morae.
    low_freq = 185.0
    high_freq = 248.0

    mora_samples = int(sample_rate * MORA_DURATION_SEC)
    pad_samples = int(sample_rate * LEAD_TAIL_SEC)
    total_samples = pad_samples * 2 + mora_samples * len(morae)
    attack = int(sample_rate * 0.015)
    release = int(sample_rate * 0.025)

    pcm = bytearray(total_samples * 2)
    phase = 0.0
    current_freq = high_freq if levels[0] == "H" else low_freq

    for i in range(total_samples):
        if i < pad_samples or i >= total_samples - pad_samples:
            sample = 0.0
        else:
            local_i = i - pad_samples
            mora_idx = min(local_i // mora_samples, len(morae) - 1)
            pos_in_mora = local_i % mora_samples

            target_freq = high_freq if levels[mora_idx] == "H" else low_freq
            # Smooth glide between mora pitch targets to avoid clicks.
            current_freq += (target_freq - current_freq) * 0.012
            phase += 2.0 * math.pi * current_freq / sample_rate

            # Soft syllable envelope inside each mora.
            if pos_in_mora < attack:
                env = pos_in_mora / max(attack, 1)
            elif pos_in_mora > mora_samples - release:
                env = (mora_samples - pos_in_mora) / max(release, 1)
            else:
                env = 1.0

            # Warm tone with light 2nd harmonic.
            tone = 0.80 * math.sin(phase) + 0.20 * math.sin(2.0 * phase)
            sample = 0.35 * env * tone

        int_val = max(-32767, min(32767, int(sample * 32767)))
        struct.pack_into("<h", pcm, i * 2, int_val)

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm)
    return buf.getvalue()


def _synthesize_voicevox_compatible(
    base_url: str,
    text: str,
    speaker: int,
    engine_name: str,
    timeout: float = 15.0,
) -> bytes:
    """Call a VOICEVOX/AivisSpeech compatible HTTP API (audio_query -> synthesis)."""
    url = base_url.rstrip("/")
    try:
        with httpx.Client(timeout=timeout) as client:
            query_resp = client.post(
                f"{url}/audio_query",
                params={"text": text, "speaker": speaker},
            )
            query_resp.raise_for_status()
            audio_query = query_resp.json()

            synth_resp = client.post(
                f"{url}/synthesis",
                params={"speaker": speaker},
                json=audio_query,
            )
            synth_resp.raise_for_status()
            return synth_resp.content
    except httpx.HTTPError as exc:
        raise TtsUnavailableError(
            f"{engine_name} backend at {url} failed or is unreachable: {exc}"
        ) from exc


def normalize_loudness_ffmpeg(wav_bytes: bytes) -> bytes:
    """Normalize WAV loudness to -16 LUFS via ffmpeg when available."""
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        return wav_bytes

    with tempfile.TemporaryDirectory() as tmpdir:
        src_path = Path(tmpdir) / "in.wav"
        dst_path = Path(tmpdir) / "out.wav"
        src_path.write_bytes(wav_bytes)
        cmd = [
            ffmpeg_bin,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(src_path),
            "-af",
            "loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ar",
            str(MOCK_SAMPLE_RATE),
            "-ac",
            "1",
            str(dst_path),
        ]
        result = subprocess.run(cmd, capture_output=True, check=False)
        if result.returncode != 0 or not dst_path.exists():
            return wav_bytes
        return dst_path.read_bytes()


def synthesize_speech(
    text: str,
    engine: str | None = None,
    speaker: int | str | None = None,
    pitch_accent: int | None = None,
    normalize: bool = False,
    cache_dir: str | Path | None = None,
) -> TtsResult:
    """Synthesize speech audio with optional SHA-256 disk caching."""
    selected = engine or os.getenv("MORA_TTS_ENGINE", "mock")
    if selected not in SUPPORTED_TTS_ENGINES:
        raise TtsUnavailableError(f"Unsupported TTS engine: {selected}")

    key = compute_cache_key(text, selected, speaker, pitch_accent, normalize)
    cache_path: Path | None = None
    if cache_dir:
        cdir = Path(cache_dir)
        cdir.mkdir(parents=True, exist_ok=True)
        cache_path = cdir / f"{key}.wav"
        if cache_path.exists():
            return TtsResult(
                audio_bytes=cache_path.read_bytes(),
                content_type="audio/wav",
                engine=selected,
                cache_status="hit",
                cache_key=key,
            )

    if selected == "mock":
        audio = synthesize_mock_wav(text=text, pitch_accent=pitch_accent)
    elif selected == "voicevox":
        base_url = os.getenv("MORA_VOICEVOX_URL", "http://localhost:50021")
        speaker_id = int(speaker) if speaker is not None else 1
        audio = _synthesize_voicevox_compatible(base_url, text, speaker_id, "voicevox")
    else:
        base_url = os.getenv("MORA_AIVISSPEECH_URL", "http://localhost:10101")
        speaker_id = int(speaker) if speaker is not None else 888753760
        audio = _synthesize_voicevox_compatible(base_url, text, speaker_id, "aivisspeech")

    if normalize:
        audio = normalize_loudness_ffmpeg(audio)

    if cache_path is not None:
        cache_path.write_bytes(audio)

    return TtsResult(
        audio_bytes=audio,
        content_type="audio/wav",
        engine=selected,
        cache_status="miss",
        cache_key=key,
    )
