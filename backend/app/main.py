"""
Svara backend - FastAPI

Implements the two endpoints the frontend already expects (see
frontend/src/lib/api.js and frontend/src/lib/speechMock.js):

  POST /api/transcribe   - real replacement for mockRecognize()
  POST /api/tts          - stub replacement for synthesizeCorrectedAudio()
                            (echoes the original audio back - voice cloning /
                            Chatterbox is a separate, not-yet-built stage 5,
                            this is intentionally NOT a real synthesis call)

Run locally with:
    cd backend
    pip install -r requirements.txt
    uvicorn app.main:app --reload --port 8000
"""

import difflib
import io
import av
import librosa
import os
from urllib.parse import quote

import numpy as np
import soundfile as sf
import torch
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from .model import get_model_bundle

app = FastAPI(title="Svara backend")

# Frontend runs on Vite's default dev port; VITE_API_URL in frontend/.env.local
# points at this server. Adjust origins if you deploy somewhere else.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Consonant groups your frontend's mock already encodes as CLP-relevant -
# reused here so real errors get flagged the same way the mock did, keeping
# the review screen's phoneme highlighting meaningful with real ASR output.
GLOTTAL_SET = set("pbtdkg")
FRICATION_SET = set("szfv")


@app.get("/health")
def health():
    return {"ok": True}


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
    Tries soundfile first (fast path for WAV/FLAC), falls back to PyAV for
    WebM/Opus and anything else soundfile can't handle."""
    try:
        return _decode_with_soundfile(raw_bytes)
    except Exception:
        return _decode_with_pyav(raw_bytes)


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
    promptText: str = Form(...),
    audio: UploadFile = File(...),
):
    raw_bytes = await audio.read()
    audio_array = _load_audio_from_upload(raw_bytes)

    bundle = get_model_bundle()  # lazy-loaded, cached after first call
    recognized_text = bundle.transcribe(audio_array)

    chars, accuracy_pct, errored_sounds = _char_level_diff(promptText, recognized_text)

    return {
        "targetText": promptText,
        "recognizedText": recognized_text,
        "chars": chars,
        "accuracyPct": accuracy_pct,
        "erroredSounds": errored_sounds,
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
async def reconstruct(audio: UploadFile = File(...)):
    """
    Voice Reconstruction feature: cleft speech in -> (real) transcription via
    the fine-tuned LoRA/DoRA model -> (PLACEHOLDER) clean, non-nasal speech
    back in the speaker's own voice timbre.

    WHAT'S REAL RIGHT NOW: the transcription. This calls the exact same
    model bundle as /api/transcribe, so `X-Recognized-Text` reflects genuine
    cleft-adapted ASR output.

    WHAT'S A PLACEHOLDER: the "reconstructed" audio. Voice conversion / TTS
    (Chatterbox, per the project plan) has not been built yet, so this
    returns the ORIGINAL recording, unchanged, as the audio payload -
    NOT synthesized speech. `X-Reconstruction-Status: stub` is set
    explicitly so this is never mistaken for real synthesis output while
    testing. Swap the body below for a real Chatterbox call once that
    prototype exists; the request/response shape (audio in, audio + headers
    out) is designed to not need to change on the frontend when you do.
    """
    raw_bytes = await audio.read()
    audio_array = _load_audio_from_upload(raw_bytes)

    bundle = get_model_bundle()
    recognized_text = bundle.transcribe(audio_array)

    # PLACEHOLDER: real voice conversion/synthesis goes here. For now,
    # the original recording is returned unchanged as the "reconstructed"
    # audio - see docstring above.
    reconstructed_audio_bytes = raw_bytes

    headers = {
        "X-Recognized-Text": quote(recognized_text),
        "X-Reconstruction-Status": "stub",
    }
    return Response(
        content=reconstructed_audio_bytes,
        media_type=audio.content_type or "audio/wav",
        headers=headers,
    )
