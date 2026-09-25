"""
Svara backend - FastAPI

Implements the two endpoints the frontend already expects (see
frontend/src/lib/api.js and frontend/src/lib/speechMock.js):

  POST /api/transcribe   - real replacement for mockRecognize()
  POST /api/tts          - stub replacement for synthesizeCorrectedAudio()
                            (echoes the original audio back - voice cloning /
                            Chatterbox is a separate, not-yet-built stage 5,
                            this is intentionally NOT a real synthesis call)

The model loads ONCE at server startup (see the startup event below), not
lazily on the first request - this is what fixes "reconstruction is
unusably slow": previously the first real user request paid the full
model-load + cold-inference cost. Now that cost is paid once, before the
server even starts accepting connections.

Run locally with:
    cd backend
    pip install -r requirements.txt
    uvicorn app.main:app --reload --port 8000
"""

import difflib
import io
import time
import av
import librosa
import os
from urllib.parse import quote

import numpy as np
import soundfile as sf
import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from . import model as model_module
from .model import get_model_bundle, get_status, load_model_bundle

app = FastAPI(title="Svara backend")


@app.on_event("startup")
def _on_startup():
    # Blocking on purpose: the server shouldn't start accepting requests
    # until the model is either ready or has failed with a clear reason -
    # both are better than a request racing an in-progress lazy load.
    load_model_bundle()


# Frontend runs on Vite's default dev port; VITE_API_URL in frontend/.env.local
# points at this server. Adjust origins if you deploy somewhere else.
#
# DEMO NOTE: the phone will load the frontend from an ngrok HTTPS URL
# (something like https://random-word-1234.ngrok-free.app), not from
# localhost. That origin is NOT in the hardcoded list above, so without the
# regex below, CORS would silently block every request from the phone even
# though the tunnel itself is working fine - it would look like "the app is
# broken" with no obvious cause. allow_origin_regex covers ngrok's free-tier
# and legacy domain patterns automatically. CORS_EXTRA_ORIGINS lets you add
# anything else (a different tunnel provider, a LAN IP) without editing code.
_extra_origins = [o.strip() for o in os.environ.get("CORS_EXTRA_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
        *_extra_origins,
    ],
    # Matches any ngrok HTTPS tunnel URL (both the current *.ngrok-free.app
    # and legacy *.ngrok.io domains). If you use a different tunnel provider
    # for Saturday, add its pattern here or pass it via CORS_EXTRA_ORIGINS.
    allow_origin_regex=r"https://.*\.ngrok-free\.app|https://.*\.ngrok\.io|https://.*\.ngrok\.app",
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=False,
)

# Consonant groups your frontend's mock already encodes as CLP-relevant -
# reused here so real errors get flagged the same way the mock did, keeping
# the review screen's phoneme highlighting meaningful with real ASR output.
GLOTTAL_SET = set("pbtdkg")
FRICATION_SET = set("szfv")


@app.get("/health")
def health():
    status = get_status()
    model_loaded = status["model_loaded"]
    adapter_present = status["adapter_present"]
    return {
        "server": True,
        "model": model_loaded,
        "adapter": adapter_present,
        "adapter_type": status["adapter_type"],
        "ready": model_loaded and adapter_present,
        "adapter_dir": model_module.ADAPTER_DIR,
        "model_name": model_module.MODEL_NAME,
        "load_seconds": status["load_seconds"],
        "error": status["error"],
        # Static, verified server config (see model.py's WhisperProcessor
        # setup) - not a per-request measurement, just what's actually
        # configured, for the Voice Reconstruction model card.
        "language": "en",
        "task": "transcribe",
        # Model routing ("Guided Session: Normal Whisper (fast) / Recording
        # Analysis & Speech Mirror: Whisper + LoRA") - see model.py's
        # ENABLE_MODEL_ROUTING. model_routing_enabled is false unless
        # explicitly opted into; fast_model_loaded is only ever true if a
        # second model actually loaded successfully, so the frontend can
        # know routing genuinely applied rather than silently no-op'd.
        "model_routing_enabled": status["model_routing_enabled"],
        "fast_model_loaded": status["fast_model_loaded"],
    }


def _require_ready():
    status = get_status()
    if not (status["model_loaded"] and status["adapter_present"]):
        raise HTTPException(
            status_code=503,
            detail=status["error"] or "Model not ready yet - check /health.",
        )


def _decode_with_soundfile(raw_bytes: bytes) -> np.ndarray:
    audio, sr = sf.read(io.BytesIO(raw_bytes))
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    if sr != 16000:
        audio = librosa.resample(audio.astype(np.float32), orig_sr=sr, target_sr=16000)
    return audio.astype(np.float32)


def _decode_with_pyav(raw_bytes: bytes) -> np.ndarray:
    """
    Decodes WebM/Opus (and most other containers/codecs) via PyAV, which
    bundles its own ffmpeg - no separate system ffmpeg install needed.

    THIS IS THE FIX FOR A REAL BUG: the browser's MediaRecorder
    (hooks/useRecorder.js) has always produced `audio/webm` blobs, but
    soundfile/libsndfile (used by `_decode_with_soundfile`) cannot decode
    WebM containers at all. Every real transcribe/reconstruct call was
    almost certainly failing and silently falling back to the offline mock
    - this is what fixes that.
    """
    container = av.open(io.BytesIO(raw_bytes))
    resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
    samples = []
    for frame in container.decode(audio=0):
        for resampled in resampler.resample(frame):
            samples.append(resampled.to_ndarray())
    container.close()
    if not samples:
        raise ValueError("No audio frames decoded from upload")
    pcm = np.concatenate(samples, axis=1).flatten()
    return (pcm.astype(np.float32) / 32768.0)


def _load_audio_from_upload(raw_bytes: bytes) -> np.ndarray:
    """Decode uploaded audio bytes to mono float32 @ 16kHz.
    Tries soundfile first (fast path for WAV/FLAC/OGG), falls back to PyAV
    for WebM/Opus/M4A and anything else soundfile can't handle."""
    try:
        return _decode_with_soundfile(raw_bytes)
    except Exception:
        return _decode_with_pyav(raw_bytes)


def _estimate_max_new_tokens(prompt_text: str | None) -> int | None:
    """When a target sentence is known, size the generation budget to it
    (~1.5 tokens/word + a safety buffer) instead of always requesting the
    full MAX_NEW_TOKENS - a real latency win for short practice sentences,
    since generate() stops early but still schedules up to the requested
    budget's worth of step overhead. Returns None (use the default) when
    there's no length signal to go on, since guessing blind on freeform
    speech risks truncating a longer utterance."""
    if not prompt_text:
        return None
    word_count = len(prompt_text.split())
    estimate = int(word_count * 1.5) + 15
    return max(24, min(estimate, 200))


def _char_level_diff(target_text: str, recognized_text: str):
    """
    Builds the same { char, status } shape the frontend's mock already
    produces, using a real diff against the ASR output instead of a
    simulated error pattern.

    NOTE - this is a word/char alignment, not true phoneme-level analysis.
    Your frontendplan.txt describes phoneme-level scoring as a target
    feature; that needs a phoneme aligner (e.g. a forced-alignment tool)
    feeding this function, not something the ASR model gives you directly.
    Flagging this honestly rather than pretending this is phoneme-accurate.
    """
    sm = difflib.SequenceMatcher(a=target_text.lower(), b=recognized_text.lower())
    chars = []
    consonant_count = 0
    error_count = 0
    errored_sounds = set()

    for tag, i1, i2, _, _ in sm.get_opcodes():
        for idx in range(i1, i2):
            raw_char = target_text[idx]
            lower = raw_char.lower()
            is_letter = lower.isalpha()
            is_relevant = lower in GLOTTAL_SET or lower in FRICATION_SET

            if not is_letter:
                chars.append({"char": raw_char, "status": "other"})
                continue

            if is_relevant:
                consonant_count += 1

            if tag == "equal":
                chars.append({"char": raw_char, "status": "match" if is_relevant else "other"})
            else:
                if is_relevant:
                    error_count += 1
                    errored_sounds.add(lower)
                chars.append({"char": raw_char, "status": "error" if is_relevant else "other"})

    accuracy_pct = 100 if consonant_count == 0 else round(100 * (consonant_count - error_count) / consonant_count)
    return chars, accuracy_pct, sorted(errored_sounds)


@app.post("/api/transcribe")
async def transcribe(
    patientId: str = Form(...),
    promptText: str = Form(None),
    audio: UploadFile = File(...),
    # "Guided Session: Normal Whisper (fast)" - the frontend's ItemCycleStep
    # (Words/Sounds/Sentences steps) sends mode="fast" for this; everything
    # else (Recording Analysis, games) omits it and gets the normal
    # adapter-merged model, unchanged from before. Ignored entirely unless
    # the server was started with ENABLE_MODEL_ROUTING - see model.py.
    mode: str = Form(None),
):
    _require_ready()
    raw_bytes = await audio.read()
    audio_array = _load_audio_from_upload(raw_bytes)

    bundle = get_model_bundle(fast=(mode == "fast"))  # already loaded at startup - fast, no load cost here
    # Real wall-clock measurement of this request's inference call - not a
    # fabricated or hardcoded figure. Excludes model load time (paid once at
    # startup, tracked separately in /health's load_seconds) and audio
    # decode time, since those aren't what "processing" means to the patient
    # watching a spinner on this specific recording.
    inference_started = time.perf_counter()
    recognized_text, confidence_pct = bundle.transcribe_long(audio_array, max_new_tokens=_estimate_max_new_tokens(promptText))
    processing_seconds = round(time.perf_counter() - inference_started, 2)

    if promptText:
        chars, accuracy_pct, errored_sounds = _char_level_diff(promptText, recognized_text)
    else:
        chars, accuracy_pct, errored_sounds = [], None, []

    return {
        "targetText": promptText,
        "recognizedText": recognized_text,
        "chars": chars,
        "accuracyPct": accuracy_pct,
        "erroredSounds": errored_sounds,
        "processingSeconds": processing_seconds,
        "confidencePct": confidence_pct,
        # Real, honest reporting of which model actually served this
        # request - "fast" only if mode="fast" was requested AND a second
        # model genuinely loaded (see get_model_bundle's fallback); never
        # claims "fast" if it silently fell back to the adapter bundle.
        "modelUsed": "fast" if (mode == "fast" and model_module.get_status()["fast_model_loaded"]) else "adapter",
    }


@app.post("/api/tts")
async def synthesize_corrected_audio(audio: UploadFile = File(...)):
    """
    STUB - stage 5 (voice-preserved synthesis / Chatterbox) is not built yet.
    Matches the frontend's current placeholder behavior exactly: echoes the
    original recording back so the Playback screen has real audio to A/B
    against. Replace this body once the Chatterbox prototype exists - the
    request/response shape here (audio in, audio out) is designed to not
    need to change on the frontend when that happens.
    """
    raw_bytes = await audio.read()
    return Response(content=raw_bytes, media_type=audio.content_type or "audio/wav")


@app.post("/api/reconstruct")
async def reconstruct(audio: UploadFile = File(...), promptText: str = Form(None)):
    """
    Voice Reconstruction feature: cleft speech in -> (real) transcription via
    the fine-tuned LoRA/DoRA model -> (PLACEHOLDER) clean, non-nasal speech
    back in the speaker's own voice timbre.

    WHAT'S REAL RIGHT NOW: the transcription, and - if the caller supplies
    `promptText` (optional, since Reconstruct is otherwise freeform) - a real
    accuracy score via the same `_char_level_diff` used by /api/transcribe,
    so there's one canonical scoring method, not two that could disagree.

    WHAT'S A PLACEHOLDER: the "reconstructed" audio. Voice conversion / TTS
    (Chatterbox, per the project plan) has not been built yet, so this
    returns the ORIGINAL recording, unchanged, as the audio payload -
    NOT synthesized speech. `X-Reconstruction-Status: stub` is set
    explicitly so this is never mistaken for real synthesis output while
    testing. Swap the body below for a real Chatterbox call once that
    prototype exists; the request/response shape (audio in, audio + headers
    out) is designed to not need to change on the frontend when you do.

    NOTE: the frontend's Voice Reconstruction screen calls /api/transcribe
    directly instead of this endpoint, specifically so it never implies
    real reconstruction exists yet. This endpoint is kept, correctly
    implemented, for when Chatterbox is actually wired up.
    """
    _require_ready()
    raw_bytes = await audio.read()
    audio_array = _load_audio_from_upload(raw_bytes)

    bundle = get_model_bundle()
    recognized_text, _confidence_pct = bundle.transcribe(audio_array, max_new_tokens=_estimate_max_new_tokens(promptText))

    # PLACEHOLDER: real voice conversion/synthesis goes here. For now,
    # the original recording is returned unchanged as the "reconstructed"
    # audio - see docstring above.
    reconstructed_audio_bytes = raw_bytes

    headers = {
        "X-Recognized-Text": quote(recognized_text),
        "X-Reconstruction-Status": "stub",
    }
    if promptText:
        _, accuracy_pct, _ = _char_level_diff(promptText, recognized_text)
        headers["X-Accuracy-Pct"] = str(accuracy_pct)

    return Response(
        content=reconstructed_audio_bytes,
        media_type=audio.content_type or "audio/wav",
        headers=headers,
    )
