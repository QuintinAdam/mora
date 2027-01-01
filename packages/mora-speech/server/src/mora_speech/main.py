# SPDX-License-Identifier: MIT
"""FastAPI application for the mora-speech HTTP API (OpenAPI 3.1 contract)."""

from __future__ import annotations

import os
import shutil
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from mora_speech import __version__
from mora_speech.accent import AccentDictionary, load_accent_dictionary
from mora_speech.kana import to_hiragana
from mora_speech.nlp import (
    EngineUnavailableError,
    available_nlp_engines,
    default_nlp_engine,
    tokenize_text,
)
from mora_speech.pitch_svg import SvgTheme, build_pitch_steps, render_pitch_svg
from mora_speech.tts import (
    SUPPORTED_TTS_ENGINES,
    TtsUnavailableError,
    cache_entry_count,
    synthesize_speech,
)


class TokenizeRequest(BaseModel):
    text: str = Field(..., min_length=1)
    engine: Literal["sudachi", "ginza", "pyopenjtalk", "mock"] | None = None
    include_ruby_html: bool = True


class TokenModel(BaseModel):
    surface: str
    lemma: str
    reading: str
    pos: list[str]
    is_oov: bool
    bunsetsu_index: int | None = None


class FuriganaSpanModel(BaseModel):
    surface: str
    reading: str
    is_kanji: bool


class TokenizeResponse(BaseModel):
    text: str
    engine: str
    tokens: list[TokenModel]
    furigana: list[FuriganaSpanModel]
    ruby_html: str | None = None


class PitchContourRequest(BaseModel):
    reading: str = Field(..., min_length=1)
    surface: str | None = None
    accent: int | None = Field(default=None, ge=0)
    particle: str = "が"
    theme: SvgTheme = "light"


class PitchStepModel(BaseModel):
    mora: str
    level: Literal["H", "L"]
    is_particle: bool
    is_downstep: bool


class PitchContourResponse(BaseModel):
    surface: str | None
    reading: str
    morae: list[str]
    mora_count: int
    accent: int | None
    alts: list[int]
    pattern: Literal["heiban", "atamadaka", "nakadaka", "odaka", "unknown"]
    source: Literal["override", "dictionary", "none"]
    particle: str
    steps: list[PitchStepModel]
    svg: str


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1)
    engine: Literal["mock", "voicevox", "aivisspeech"] | None = None
    speaker: int | str | None = None
    pitch_accent: int | None = Field(default=None, ge=0)
    normalize: bool = False


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    version: str
    nlp_engines: dict[str, object]
    accent_dict: dict[str, object]
    tts: dict[str, object]


def _cors_origins() -> list[str]:
    raw = os.getenv("MORA_CORS_ORIGINS", "")
    if not raw.strip():
        return []
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def create_app() -> FastAPI:
    """Create and configure the mora-speech FastAPI application."""

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.accent_dict = load_accent_dictionary(os.getenv("MORA_ACCENT_DICT_PATH"))
        app.state.tts_cache_dir = os.getenv("MORA_TTS_CACHE_DIR") or None
        yield

    application = FastAPI(
        title="Mora Speech API",
        version=__version__,
        summary="Japanese tokenization, furigana, pitch-accent SVG contours, and TTS.",
        lifespan=lifespan,
    )

    # Initialize defaults synchronously so tests without lifespan context still work cleanly.
    application.state.accent_dict = load_accent_dictionary(os.getenv("MORA_ACCENT_DICT_PATH"))
    application.state.tts_cache_dir = os.getenv("MORA_TTS_CACHE_DIR") or None

    origins = _cors_origins()
    if origins:
        application.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_credentials=False,
            allow_methods=["GET", "POST", "OPTIONS"],
            allow_headers=["*"],
        )

    @application.exception_handler(RequestValidationError)
    async def validation_error_handler(_request, exc: RequestValidationError):
        return JSONResponse(
            status_code=422,
            content={"detail": str(exc.errors()), "code": "validation_error"},
        )

    @application.get("/health", response_model=HealthResponse)
    async def health() -> HealthResponse:
        accent_dict: AccentDictionary = application.state.accent_dict
        cache_dir: str | None = application.state.tts_cache_dir
        preferred_nlp = os.getenv("MORA_NLP_ENGINE") or None
        default_tts = os.getenv("MORA_TTS_ENGINE", "mock")
        return HealthResponse(
            status="ok",
            version=__version__,
            nlp_engines={
                "default": default_nlp_engine(preferred_nlp),
                "available": available_nlp_engines(),
            },
            accent_dict=accent_dict.status(),
            tts={
                "default_engine": default_tts,
                "available_engines": list(SUPPORTED_TTS_ENGINES),
                "cache_dir": cache_dir,
                "cache_entries": cache_entry_count(cache_dir),
                "ffmpeg_available": shutil.which("ffmpeg") is not None,
            },
        )

    @application.post("/v1/tokenize", response_model=TokenizeResponse)
    async def tokenize(req: TokenizeRequest):
        preferred = req.engine or os.getenv("MORA_NLP_ENGINE") or None
        try:
            engine_used, tokens, furigana, ruby_html = tokenize_text(
                req.text,
                engine=preferred,
                include_ruby_html=req.include_ruby_html,
            )
        except EngineUnavailableError as exc:
            return JSONResponse(
                status_code=503,
                content={"detail": str(exc), "code": "engine_unavailable"},
            )

        return TokenizeResponse(
            text=req.text,
            engine=engine_used,
            tokens=[
                TokenModel(
                    surface=t.surface,
                    lemma=t.lemma,
                    reading=t.reading,
                    pos=t.pos,
                    is_oov=t.is_oov,
                    bunsetsu_index=t.bunsetsu_index,
                )
                for t in tokens
            ],
            furigana=[
                FuriganaSpanModel(
                    surface=s.surface,
                    reading=s.reading,
                    is_kanji=s.is_kanji,
                )
                for s in furigana
            ],
            ruby_html=ruby_html,
        )

    @application.post("/v1/pitch/contour", response_model=PitchContourResponse)
    async def pitch_contour(req: PitchContourRequest):
        accent_dict: AccentDictionary = application.state.accent_dict
        norm_reading = to_hiragana(req.reading.strip())

        accent: int | None = req.accent
        alts: list[int] = []
        source: Literal["override", "dictionary", "none"] = "none"

        if accent is not None:
            source = "override"
        else:
            entry = accent_dict.lookup(norm_reading, surface=req.surface)
            if entry is not None:
                accent = entry.accent
                alts = list(entry.alts)
                source = "dictionary"

        morae, pattern, steps = build_pitch_steps(
            reading=norm_reading,
            accent=accent,
            particle=req.particle,
        )
        svg = render_pitch_svg(
            reading=norm_reading,
            steps=steps,
            pattern=pattern,
            accent=accent,
            surface=req.surface,
            theme=req.theme,
        )

        return PitchContourResponse(
            surface=req.surface,
            reading=norm_reading,
            morae=morae,
            mora_count=len(morae),
            accent=accent,
            alts=alts,
            pattern=pattern,
            source=source,
            particle=to_hiragana(req.particle.strip()) if req.particle else "",
            steps=[
                PitchStepModel(
                    mora=s.mora,
                    level=s.level,
                    is_particle=s.is_particle,
                    is_downstep=s.is_downstep,
                )
                for s in steps
            ],
            svg=svg,
        )

    @application.post("/v1/tts")
    async def tts(req: TtsRequest):
        cache_dir: str | None = application.state.tts_cache_dir
        try:
            result = synthesize_speech(
                text=req.text,
                engine=req.engine,
                speaker=req.speaker,
                pitch_accent=req.pitch_accent,
                normalize=req.normalize,
                cache_dir=cache_dir,
            )
        except TtsUnavailableError as exc:
            return JSONResponse(
                status_code=503,
                content={"detail": str(exc), "code": "tts_unavailable"},
            )

        return Response(
            content=result.audio_bytes,
            media_type=result.content_type,
            headers={
                "X-Mora-Cache": result.cache_status,
                "X-Mora-Engine": result.engine,
                "X-Mora-Cache-Key": result.cache_key,
            },
        )

    return application


app = create_app()
