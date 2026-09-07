"""
Loads openai/whisper-small + your fine-tuned LoRA/DoRA adapter ONCE, at
FastAPI startup (see main.py's startup event) - not lazily on the first
request. This is the fix for "reconstruction is unusably slow": the old
lru_cache-based lazy loading meant the very first real user request paid
the full cost of downloading/loading the model AND a cold-start inference
(CUDA kernel warmup etc.), which can be tens of seconds. Startup pays that
cost once, before anyone is waiting on it, and includes a real warmup
inference so even the user's first real request is fast.

IMPORTANT - if ADAPTER_DIR only contains tokenizer/config/README files (no
adapter_model.safetensors), the app will still start, but /health will
report adapter: false and reconstruction endpoints will return a clear 503
rather than crash-looping the whole server.
"""

from __future__ import annotations

import os
import time

import numpy as np
import torch
from peft import PeftModel
from transformers import WhisperForConditionalGeneration, WhisperProcessor

MODEL_NAME = "openai/whisper-small"

_REPO_ROOT = os.path.join(os.path.dirname(__file__), "..", "..")


def _has_adapter_weights(path: str) -> bool:
    return os.path.isdir(path) and (
        os.path.exists(os.path.join(path, "adapter_model.safetensors"))
        or os.path.exists(os.path.join(path, "adapter_model.bin"))
    )


def _autodetect_adapter_dir() -> str:
    """Scans a few real, known candidate locations from this project's own
    structure (Kaggle LoRA/DoRA output, the personal-project adapter) for
    one that actually contains weight files - not just a guess at one fixed
    path. Returns the first real match, or the original default guess
    (unchanged behavior) if nothing is found, so /health can still report
    exactly what's missing."""
    candidates = [
        os.path.join(_REPO_ROOT, "results", "Lora", "whisper_cleft_kaggle", "lora_run", "final_adapter"),
        os.path.join(_REPO_ROOT, "results", "Dora", "whisper_cleft_kaggle", "dora_run", "final_adapter"),
        # Local UltraSuite LoRA run - matches the adapter this report's
        # results (70.85% WER) actually came from, when trained/saved
        # locally rather than pulled back from Kaggle.
        os.path.join(_REPO_ROOT, "results", "adapters", "ultrasuite_lora"),
        os.path.join(_REPO_ROOT, "results", "adapters", "personal_lora_v3"),
        os.path.join(_REPO_ROOT, "results", "personal", "personal_dora_adapter"),
    ]
    for c in candidates:
        if _has_adapter_weights(c):
            return c
    return candidates[0]  # unchanged fallback - /health will report adapter: false


# Point this at whichever adapter you want the app to serve - LoRA or DoRA.
# Override with: export ADAPTER_DIR=/path/to/final_adapter
ADAPTER_DIR = os.environ.get("ADAPTER_DIR") or _autodetect_adapter_dir()

MAX_NEW_TOKENS = int(os.environ.get("MAX_NEW_TOKENS", "200"))


class ModelBundle:
    def __init__(self, model, processor, device):
        self.model = model
        self.processor = processor
        self.device = device

    def transcribe(self, audio_array: np.ndarray, max_new_tokens: int = None) -> str:
        inputs = self.processor.feature_extractor(
            audio_array, sampling_rate=16000, return_tensors="pt"
        ).input_features.to(self.device)
        with torch.no_grad():
            ids = self.model.generate(
                inputs,
                max_new_tokens=max_new_tokens or MAX_NEW_TOKENS,
                num_beams=5,  # beam search instead of greedy (num_beams=1) - the old default
                do_sample=False,  # deterministic decoding, explicit rather than relying on num_beams>1's implicit default
                repetition_penalty=1.3,  # discourages the repetition-loop hallucination pattern
                language="en",
                task="transcribe",
            )
        return self.processor.tokenizer.decode(ids[0], skip_special_tokens=True)


# --- Module-level state, populated once by load_model_bundle() at startup ---
_bundle: ModelBundle | None = None
_status = {
    "model_loaded": False,
    "adapter_present": False,
    "adapter_type": None,  # "LoRA" | "DoRA" | None - read from the real config, not guessed
    "error": None,
    "load_seconds": None,
}


def _detect_adapter_type(adapter_dir: str) -> str | None:
    """Reads adapter_config.json's real `use_dora` flag - not inferred from
    the folder name (e.g. 'lora_run' vs 'dora_run'), which could be wrong
    if someone renames a folder."""
    import json

    config_path = os.path.join(adapter_dir, "adapter_config.json")
    if not os.path.exists(config_path):
        return None
    try:
        with open(config_path) as f:
            config = json.load(f)
        return "DoRA" if config.get("use_dora") else "LoRA"
    except Exception:
        return None


def get_status() -> dict:
    """Cheap, non-blocking - used by /health. Never triggers a load."""
    return dict(_status)


def get_model_bundle() -> ModelBundle:
    """Returns the already-loaded bundle. Raises clearly if startup hasn't
    completed yet or failed - callers (the API routes) turn this into a 503,
    never a silent lazy-load, so a request can never trigger a multi-second
    model load on the user's time."""
    if _bundle is None:
        raise RuntimeError(
            "Model not loaded yet. This should only happen if a request "
            "arrives before FastAPI's startup event has finished, or if "
            f"startup failed - check server logs. Last known error: {_status['error']}"
        )
    return _bundle


def _load_with_local_files_only_fallback(loader_fn, *args, **kwargs):
    """Tries local_files_only=True first (fast path, no network round-trip
    to check for cache validity) - falls back to allowing a network download
    only if nothing is cached locally yet. This is the "local_files_only
    after the first download" behavior: every run after the very first one
    on a machine takes this fast path."""
    try:
        return loader_fn(*args, local_files_only=True, **kwargs)
    except Exception:
        return loader_fn(*args, **kwargs)


def load_model_bundle() -> None:
    """Called exactly once, from FastAPI's startup event. Populates the
    module-level _bundle and _status. Never raises - failures are recorded
    in _status so /health can report them, rather than crashing the whole
    server (a missing adapter shouldn't take down the app)."""
    global _bundle, _status
    start = time.time()

    _status["adapter_present"] = _has_adapter_weights(ADAPTER_DIR)
    _status["adapter_type"] = _detect_adapter_type(ADAPTER_DIR) if _status["adapter_present"] else None
    if not _status["adapter_present"]:
        _status["error"] = (
            f"ADAPTER_DIR ({ADAPTER_DIR}) missing or has no adapter_model.safetensors/.bin. "
            "Server will run, but /api/reconstruct and /api/transcribe will 503 until this is fixed."
        )
        print("[startup] WARNING:", _status["error"])
        return

    try:
        device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"[startup] Loading {MODEL_NAME} on {device}...")

        processor = _load_with_local_files_only_fallback(
            WhisperProcessor.from_pretrained, MODEL_NAME, language="en", task="transcribe"
        )
        base = _load_with_local_files_only_fallback(
            WhisperForConditionalGeneration.from_pretrained, MODEL_NAME
        )
        # Explicitly force English-transcribe mode on the generation config
        # itself (the modern, correct mechanism) - forced_decoder_ids=None
        # is correct ALONGSIDE this, not instead of it. Without setting
        # language/task here, nothing actually constrains decoding mode at
        # generation time regardless of what the processor was built with.
        base.generation_config.language = "en"
        base.generation_config.task = "transcribe"
        base.generation_config.forced_decoder_ids = None
        base.generation_config.suppress_tokens = []

        peft_model = PeftModel.from_pretrained(base, ADAPTER_DIR)
        merged = peft_model.merge_and_unload()
        merged.to(device)
        merged.eval()

        bundle = ModelBundle(model=merged, processor=processor, device=device)

        # Warm-up inference: on GPU especially, the first .generate() call
        # pays a real one-time cost (CUDA kernel selection/compilation) that
        # has nothing to do with model loading. Paying it here, at startup,
        # means the user's actual first request doesn't eat that cost.
        print("[startup] Warming up with one dummy inference...")
        warmup_audio = np.zeros(16000, dtype=np.float32)  # 1s of silence
        bundle.transcribe(warmup_audio)

        _bundle = bundle
        _status["model_loaded"] = True
        _status["error"] = None
        _status["load_seconds"] = round(time.time() - start, 1)
        print(f"[startup] Ready in {_status['load_seconds']}s.")
    except Exception as e:
        _status["error"] = f"Model load failed: {e}"
        print("[startup] ERROR:", _status["error"])
