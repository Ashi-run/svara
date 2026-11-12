"""Speaker reference ("voice profile") storage for XTTS cloning.

A profile is one cleaned mono 22.05 kHz WAV of the patient's own voice.
XTTS v2 clones well from roughly 6-30 s of clean speech.
"""
from __future__ import annotations

import io
import re
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

VOICE_DIR = Path(__file__).resolve().parent.parent / "storage" / "voices"
TARGET_SR = 22_050
MIN_SECONDS = 3.0      # hard minimum
GOOD_SECONDS = 6.0     # below this we warn
MAX_SECONDS = 30.0     # longer clips are trimmed
_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class VoiceProfileError(ValueError):
    pass


def valid_id(speaker_id: str) -> str:
    if not _ID_RE.match(speaker_id or ""):
        raise VoiceProfileError("speaker_id must be 1-64 chars of letters, digits, _ or -")
    return speaker_id


def profile_path(speaker_id: str) -> Path:
    return VOICE_DIR / f"{valid_id(speaker_id)}.wav"


def exists(speaker_id: str) -> bool:
    return profile_path(speaker_id).is_file()


def _decode(data: bytes) -> tuple[np.ndarray, int]:
    """Decode WAV directly, then browser audio with PyAV or ffmpeg."""
    try:
        audio, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=False)
        return audio, sr
    except Exception:
        pass

    try:
        import av

        container = av.open(io.BytesIO(data))
        resampler = av.AudioResampler(format="fltp", layout="mono", rate=TARGET_SR)
        samples = []
        for frame in container.decode(audio=0):
            for resampled in resampler.resample(frame):
                samples.append(resampled.to_ndarray())
        container.close()
        if samples:
            return np.concatenate(samples, axis=1).reshape(-1).astype(np.float32), TARGET_SR
    except Exception:
        pass

    try:
        proc = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", "pipe:0", "-f", "wav", "-ac", "1",
             "-ar", str(TARGET_SR), "pipe:1"],
            input=data, capture_output=True, check=True, timeout=60,
        )
        return sf.read(io.BytesIO(proc.stdout), dtype="float32")
    except Exception as exc:
        raise VoiceProfileError(f"Could not decode audio: {exc}") from exc


def _resample(audio: np.ndarray, sr: int) -> np.ndarray:
    if sr == TARGET_SR:
        return audio
    n_out = int(round(len(audio) * TARGET_SR / sr))
    x_old = np.linspace(0.0, 1.0, num=len(audio), endpoint=False)
    x_new = np.linspace(0.0, 1.0, num=n_out, endpoint=False)
    return np.interp(x_new, x_old, audio).astype(np.float32)


def _trim_silence(audio: np.ndarray, thresh: float = 0.01) -> np.ndarray:
    idx = np.where(np.abs(audio) > thresh)[0]
    if idx.size == 0:
        return audio
    pad = int(0.1 * TARGET_SR)
    return audio[max(idx[0] - pad, 0): idx[-1] + pad]


def save_profile(speaker_id: str, data: bytes) -> dict:
    path = profile_path(speaker_id)
    audio, sr = _decode(data)
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    audio = _resample(audio.astype(np.float32), sr)
    audio = _trim_silence(audio)
    peak = float(np.max(np.abs(audio))) if audio.size else 0.0
    if peak < 1e-3:
        raise VoiceProfileError("Recording is silent.")
    audio = audio / peak * 0.95  # peak-normalise
    seconds = len(audio) / TARGET_SR
    if seconds < MIN_SECONDS:
        raise VoiceProfileError(f"Need at least {MIN_SECONDS:.0f}s of speech, got {seconds:.1f}s.")
    audio = audio[: int(MAX_SECONDS * TARGET_SR)]
    VOICE_DIR.mkdir(parents=True, exist_ok=True)
    sf.write(path, audio, TARGET_SR, subtype="PCM_16")
    return {
        "speaker_id": speaker_id,
        "seconds": round(len(audio) / TARGET_SR, 2),
        "quality_warning": seconds < GOOD_SECONDS,
    }


def delete_profile(speaker_id: str) -> bool:
    p = profile_path(speaker_id)
    if p.is_file():
        p.unlink()
        return True
    return False
