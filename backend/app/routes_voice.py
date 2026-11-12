"""Voice-preservation routes for Svara.

Endpoints
---------
POST   /api/voice/enroll      form: speaker_id, audio(file)  -> save the patient's voice reference
GET    /api/voice/{id}        -> {"enrolled": bool}
DELETE /api/voice/{id}
POST   /api/tts               form: text, speaker_id          -> audio/wav in the patient's voice
POST   /api/reconstruct       form: audio(file), speaker_id, [target_text]
                              -> audio/wav; headers carry transcript + corrected text

Response header X-Voice-Backend tells the frontend whether real cloning ran
("xtts") or the demo passthrough ("echo").

Wiring (backend/app/main.py)
----------------------------
    from .routes_voice import router as voice_router, set_transcriber
    app.include_router(voice_router)
    set_transcriber(your_existing_function)   # (bytes, filename|None) -> str
"""
from __future__ import annotations

import json
import logging
import os
from typing import Callable, Optional
from urllib.parse import quote

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response

from . import voice_profile as vp
from .prompt_match import PromptMatcher
from .text_correct import TextCorrector
from .tts_xtts import XTTSUnavailable, backend_name, get_engine

log = logging.getLogger("svara.voice")
router = APIRouter()

MAX_UPLOAD_BYTES = 25 * 1024 * 1024
MAX_TEXT_CHARS = 600

_transcriber: Optional[Callable[[bytes, Optional[str]], str]] = None
_matcher: Optional[PromptMatcher] = None
_corrector: Optional[TextCorrector] = None


def get_corrector() -> Optional[TextCorrector]:
    """Load the offline corrector on demand; TEXT_CORRECT=0 disables it."""
    global _corrector
    if os.getenv("TEXT_CORRECT", "1") == "0":
        return None
    if _corrector is None:
        try:
            _corrector = TextCorrector()
            if _matcher is not None:
                for prompt in _matcher._prompts.values():
                    _corrector.add_protected(prompt)
        except Exception:
            log.exception("TextCorrector unavailable; word-level correction disabled")
            return None
    return _corrector


def set_prompts(prompts, tau: Optional[float] = None) -> None:
    """Register the known practice prompts for matching and protection."""
    global _matcher
    _matcher = PromptMatcher(prompts, tau)
    if _corrector is not None:
        for prompt in _matcher._prompts.values():
            _corrector.add_protected(prompt)


def set_transcriber(fn: Callable[[bytes, Optional[str]], str]) -> None:
    """Register the Whisper transcription function used by /api/reconstruct."""
    global _transcriber
    _transcriber = fn


async def _read(upload: UploadFile) -> bytes:
    data = await upload.read()
    if not data:
        raise HTTPException(400, "Empty audio upload.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Audio file too large.")
    return data


def _synth(text: str, speaker_id: str) -> tuple[bytes, str]:
    text = (text or "").strip()
    if not text:
        raise HTTPException(400, "text is empty.")
    if len(text) > MAX_TEXT_CHARS:
        raise HTTPException(400, f"text too long (max {MAX_TEXT_CHARS} chars).")
    try:
        vp.valid_id(speaker_id)
    except vp.VoiceProfileError as exc:
        raise HTTPException(400, str(exc))
    if not vp.exists(speaker_id):
        raise HTTPException(404, "No voice profile for this speaker. Enroll first via /api/voice/enroll.")

    backend = backend_name()
    if backend == "echo":
        # Demo passthrough: return the enrolment clip itself (clearly flagged).
        return vp.profile_path(speaker_id).read_bytes(), "echo"
    try:
        wav = get_engine().synthesize(text, vp.profile_path(speaker_id), language="en")
    except XTTSUnavailable as exc:
        raise HTTPException(503, str(exc))
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:  # model/runtime failure
        log.exception("XTTS synthesis failed")
        raise HTTPException(500, f"Synthesis failed: {exc}")
    return wav, "xtts"


@router.post("/api/voice/enroll")
async def enroll(speaker_id: str = Form(...), audio: UploadFile = File(...)):
    data = await _read(audio)
    try:
        info = vp.save_profile(speaker_id, data)
    except vp.VoiceProfileError as exc:
        raise HTTPException(400, str(exc))
    return info


@router.get("/api/voice/{speaker_id}")
def voice_status(speaker_id: str):
    try:
        return {"speaker_id": speaker_id, "enrolled": vp.exists(speaker_id)}
    except vp.VoiceProfileError as exc:
        raise HTTPException(400, str(exc))


@router.delete("/api/voice/{speaker_id}")
def voice_delete(speaker_id: str):
    try:
        return {"deleted": vp.delete_profile(speaker_id)}
    except vp.VoiceProfileError as exc:
        raise HTTPException(400, str(exc))


@router.post("/api/tts")
async def tts(text: str = Form(...), speaker_id: str = Form(...)):
    wav, used = _synth(text, speaker_id)
    return Response(wav, media_type="audio/wav", headers={"X-Voice-Backend": used, "Access-Control-Expose-Headers": "X-Voice-Backend"})


@router.post("/api/correct")
async def correct_text(text: str = Form(...)):
    """Apply conservative offline word-level correction without synthesizing audio."""
    corrector = get_corrector()
    if corrector is None:
        raise HTTPException(503, "Text corrector unavailable.")
    result = corrector.correct(text)
    return {
        "original": result.original,
        "corrected": result.text,
        "changed": result.changed,
        "edits": [edit.__dict__ for edit in result.edits],
    }


@router.post("/api/match")
async def match_prompt(text: str = Form(...), target_text: Optional[str] = Form(None)):
    """Match a transcript against the configured closed practice-prompt set."""
    if _matcher is None:
        raise HTTPException(503, "Prompt set not configured (call set_prompts at startup).")
    result = _matcher.match(text)
    response = {
        "matched": result.matched,
        "prompt": result.prompt,
        "score": round(result.score, 1),
        "tau": _matcher.tau,
    }
    if target_text:
        response["target_similarity"] = round(_matcher.similarity_to(text, target_text), 1)
    return response


@router.post("/api/reconstruct")
async def reconstruct(
    audio: UploadFile = File(...),
    speaker_id: str = Form(...),
    target_text: Optional[str] = Form(None),
    autocorrect: bool = Form(True),
):
    """Recording -> ASR -> corrected text -> XTTS in the speaker's own voice.

    Corrected text = explicit target, matched practice prompt, or a corrected
    transcript. Set autocorrect=false to preserve the original transcript.
    """
    data = await _read(audio)
    transcript = ""
    if _transcriber is not None:
        try:
            transcript = _transcriber(data, audio.filename)
        except Exception as exc:
            log.exception("ASR failed during reconstruct")
            raise HTTPException(500, f"Transcription failed: {exc}")
    match = _matcher.match(transcript) if (_matcher and transcript.strip()) else None
    corrected = (target_text or "").strip() or (match.prompt if match and match.matched else "")
    edits: list = []
    if not corrected and transcript.strip():
        corrected = transcript.strip()
        corrector = get_corrector() if autocorrect else None
        if corrector is not None:
            result = corrector.correct(corrected)
            corrected = result.text
            edits = [edit.__dict__ for edit in result.edits]
    if not corrected:
        raise HTTPException(422, "Nothing to synthesize: no target_text and ASR returned no text.")
    wav, used = _synth(corrected, speaker_id)
    return Response(
        wav,
        media_type="audio/wav",
        headers={
            "X-Voice-Backend": used,
            "X-Transcript": quote(transcript, safe=""),
            "X-Corrected-Text": quote(corrected, safe=""),
            "X-Match-Score": f"{match.score:.1f}" if match else "",
            "X-Matched-Prompt": quote(match.prompt or "", safe="") if match else "",
            "X-Attempt-Matched": "1" if (match and match.matched) else "0",
            "X-Word-Edits": quote(json.dumps(edits), safe=""),
            "Access-Control-Expose-Headers": (
                "X-Voice-Backend, X-Transcript, X-Corrected-Text, X-Match-Score, "
                "X-Matched-Prompt, X-Attempt-Matched, X-Word-Edits"
            ),
        },
    )
