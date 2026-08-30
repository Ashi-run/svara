"""
Bridge between the fine-tuned Whisper LoRA model and the API.

This loads lazily (only on first request) so the server can start even
before the model checkpoint is in place. Swap `_run_model` for your real
checkpoint-loading logic from Final_Recovery_and_Rigorous_Evaluation.
"""
from app.config import MODEL_PATH

_model = None


def _load_model():
    global _model
    if _model is None:
        # TODO: replace with real loading, e.g.:
        # from peft import PeftModel
        # from transformers import WhisperForConditionalGeneration
        # base = WhisperForConditionalGeneration.from_pretrained("openai/whisper-small")
        # _model = PeftModel.from_pretrained(base, MODEL_PATH)
        _model = "stub-model"
    return _model


def transcribe(audio_path: str) -> dict:
    _load_model()
    # TODO: replace with real inference call.
    return {"predicted_text": "[stub transcription]", "confidence": 0.0}
