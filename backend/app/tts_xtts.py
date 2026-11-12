"""Voice-preserving synthesis for Svara using Coqui XTTS v2.

Design notes
------------
* The model is loaded lazily on first use (or at startup if XTTS_PRELOAD=1) so the
  Whisper-only endpoints keep working on machines without TTS dependencies.
* Synthesis is serialised with a lock: XTTS is not safe to call concurrently on one GPU.
* Output is mono float32 at 24 kHz (XTTS native rate), encoded as 16-bit PCM WAV.

Env vars
--------
TTS_BACKEND   xtts | echo        (default: xtts). "echo" returns a tone-free passthrough
                                 for demos where XTTS is not installed.
XTTS_MODEL    default "tts_models/multilingual/multi-dataset/xtts_v2"
XTTS_DEVICE   cuda | cpu | auto  (default: auto)
XTTS_PRELOAD  1 to load at startup
COQUI_TOS_AGREED=1 must be set to download the model non-interactively
              (XTTS v2 is under the Coqui Public Model License: non-commercial use).
"""
from __future__ import annotations

import io
import logging
import os
import threading
from pathlib import Path

import numpy as np
import soundfile as sf

log = logging.getLogger("svara.xtts")

XTTS_SAMPLE_RATE = 24_000
DEFAULT_MODEL = "tts_models/multilingual/multi-dataset/xtts_v2"
_DLL_DIRECTORY_HANDLES = []


def _configure_windows_ffmpeg_dlls() -> None:
    """Make shared FFmpeg DLLs discoverable by TorchCodec on Windows."""
    if os.name != "nt":
        return
    candidates = []
    configured = os.environ.get("FFMPEG_BIN", "").strip()
    if configured:
        candidates.append(Path(configured))
    candidates.extend(
        Path(path)
        for path in os.environ.get("PATH", "").split(os.pathsep)
        if path
    )
    winget_root = Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft" / "WinGet" / "Packages"
    if winget_root.is_dir():
        candidates.extend(winget_root.glob("Gyan.FFmpeg.Shared_*/*/bin"))

    for directory in candidates:
        if not (directory / "avcodec-63.dll").is_file():
            continue
        os.environ["PATH"] = str(directory) + os.pathsep + os.environ.get("PATH", "")
        try:
            _DLL_DIRECTORY_HANDLES.append(os.add_dll_directory(str(directory)))
        except (AttributeError, OSError):
            pass
        return


class XTTSUnavailable(RuntimeError):
    """Raised when the XTTS dependency or weights cannot be loaded."""


class XTTSEngine:
    def __init__(self) -> None:
        self._tts = None
        self._lock = threading.Lock()
        self.model_name = os.getenv("XTTS_MODEL", DEFAULT_MODEL)
        self.device = self._pick_device(os.getenv("XTTS_DEVICE", "auto"))

    @staticmethod
    def _pick_device(requested: str) -> str:
        if requested in ("cuda", "cpu"):
            return requested
        try:
            import torch

            return "cuda" if torch.cuda.is_available() else "cpu"
        except Exception:  # torch missing
            return "cpu"

    @property
    def loaded(self) -> bool:
        return self._tts is not None

    def load(self) -> None:
        if self._tts is not None:
            return
        with self._lock:
            if self._tts is not None:
                return
            os.environ.setdefault("COQUI_TOS_AGREED", "1")
            _configure_windows_ffmpeg_dlls()
            try:
                from TTS.api import TTS  # provided by `coqui-tts` (idiap fork) or `TTS`
            except Exception as exc:  # pragma: no cover - depends on env
                raise XTTSUnavailable(
                    "Coqui TTS is not installed. `pip install coqui-tts` in a Python "
                    "3.9-3.12 environment."
                ) from exc
            log.info("Loading XTTS model %s on %s ...", self.model_name, self.device)
            try:
                self._tts = TTS(self.model_name).to(self.device)
            except Exception as exc:  # pragma: no cover
                raise XTTSUnavailable(f"Could not load XTTS model: {exc}") from exc
            log.info("XTTS ready.")

    def synthesize(self, text: str, speaker_wav: str | Path, language: str = "en") -> bytes:
        """Return WAV bytes of `text` spoken in the voice of `speaker_wav`."""
        text = (text or "").strip()
        if not text:
            raise ValueError("text is empty")
        self.load()
        with self._lock:
            wav = self._tts.tts(
                text=text,
                speaker_wav=str(speaker_wav),
                language=language,
                split_sentences=True,
            )
        audio = np.asarray(wav, dtype=np.float32)
        buf = io.BytesIO()
        sf.write(buf, audio, XTTS_SAMPLE_RATE, format="WAV", subtype="PCM_16")
        return buf.getvalue()


_engine: XTTSEngine | None = None


def get_engine() -> XTTSEngine:
    global _engine
    if _engine is None:
        _engine = XTTSEngine()
    return _engine


def backend_name() -> str:
    return os.getenv("TTS_BACKEND", "xtts").lower()
