"""
Basic validation for uploaded audio: format, minimum duration, non-empty.
"""
import io
import wave

ALLOWED_CONTENT_TYPES = {"audio/wav", "audio/x-wav", "audio/webm", "audio/ogg", "audio/mpeg"}
MIN_DURATION_SECONDS = 0.3


class AudioValidationError(Exception):
    pass


def validate_audio(content_type: str, audio_bytes: bytes):
    if not audio_bytes:
        raise AudioValidationError("Uploaded audio is empty.")

    if content_type not in ALLOWED_CONTENT_TYPES:
        raise AudioValidationError(f"Unsupported audio format: {content_type}")

    # Duration check only works reliably for WAV; skip gracefully for
    # compressed formats (webm/ogg/mp3) since decoding those needs extra deps.
    if content_type in {"audio/wav", "audio/x-wav"}:
        try:
            with wave.open(io.BytesIO(audio_bytes), "rb") as w:
                duration = w.getnframes() / float(w.getframerate())
            if duration < MIN_DURATION_SECONDS:
                raise AudioValidationError(
                    f"Recording too short ({duration:.2f}s); minimum is {MIN_DURATION_SECONDS}s."
                )
        except wave.Error:
            raise AudioValidationError("Could not read WAV audio; file may be corrupt.")
