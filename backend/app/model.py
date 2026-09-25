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

import math
import os
import time

import numpy as np
import torch
from peft import PeftModel
from transformers import WhisperForConditionalGeneration, WhisperProcessor

MODEL_NAME = "openai/whisper-small"

_REPO_ROOT = os.path.join(os.path.dirname(__file__), "..", "..")

# --- CTranslate2 (merged + int8-quantized) loading path ---------------------
#
# HONEST STATE AS OF THIS EDIT: no CTranslate2 checkpoint ships in this repo.
# There is no `.ipynb` export notebook, no ctranslate2 model directory, and
# no CT2-related dependency anywhere in requirements.txt before this change -
# I checked. The path below is real, working code, but it is untested
# against an actual checkpoint because none exists here to test against.
# It activates ONLY when you point CT2_MODEL_DIR at the directory your
# NMCPC export notebook produces (a folder with model.bin + config.json +
# vocabulary.json, the standard faster-whisper/ctranslate2 export layout).
# Until then, CT2_MODEL_DIR is unset, `_ct2_available()` is False, and the
# server behaves exactly as before - loading via transformers+peft below.
#
#   export CT2_MODEL_DIR=/path/to/your/merged-ct2-int8-checkpoint
#   export CT2_COMPUTE_TYPE=int8   # int8 / int8_float16 / float16 / float32
#
# If CT2_MODEL_DIR isn't set, a few real candidate locations under this
# project's own results/ folder are checked automatically (same pattern as
# _autodetect_adapter_dir below) - so once you drop your exported checkpoint
# folder into results/, this picks it up with zero config. Name your folder
# one of these, or just set CT2_MODEL_DIR to whatever you actually called it.
CT2_AUTODETECT_CANDIDATES = [
    "ct2",
    "ct2_int8",
    "whisper_ct2_int8",
    os.path.join("adapters", "ct2"),
    os.path.join("adapters", "merged_ct2_int8"),
    os.path.join("personal", "ct2"),
]
#
# Why faster-whisper instead of raw ctranslate2: the raw ctranslate2 API
# only runs the seq2seq model - you'd have to hand-implement Whisper's mel
# feature extraction, sliding-window chunking, and token decoding yourself.
# faster-whisper is the standard wrapper that does exactly that on top of a
# ctranslate2-exported Whisper checkpoint, which is what "the NMCPC
# pipeline's export notebook" almost certainly produces (it's the same tool
# most LoRA-Whisper-to-CT2 export notebooks target). If your notebook
# instead exports a raw ctranslate2 translator with no faster-whisper
# wrapper, this loader will fail clearly at startup (see load_model_bundle)
# rather than silently misbehaving - swap in ctranslate2's raw API at the
# marked spot below if that's your case.
def _autodetect_ct2_dir() -> str:
    """Mirrors _autodetect_adapter_dir()'s approach below: checks real
    candidate paths under results/ for an actual model.bin, rather than
    guessing one fixed path. Returns "" (not found) if none match - callers
    treat that exactly like CT2_MODEL_DIR being unset."""
    for name in CT2_AUTODETECT_CANDIDATES:
        candidate = os.path.join(_REPO_ROOT, "results", name)
        if os.path.isdir(candidate) and os.path.exists(os.path.join(candidate, "model.bin")):
            return candidate
    return ""


CT2_MODEL_DIR = os.environ.get("CT2_MODEL_DIR", "").strip() or _autodetect_ct2_dir()
CT2_COMPUTE_TYPE = os.environ.get("CT2_COMPUTE_TYPE", "int8")
CT2_BEAM_SIZE = int(os.environ.get("CT2_BEAM_SIZE", "5"))  # matches num_beams=5 below, for comparable output


def _ct2_available() -> bool:
    """Cheap existence check - a real 'does this look like a CT2 export
    directory' check, not just 'is the env var set', so a typo'd path fails
    loudly with a clear error instead of a confusing import-time crash."""
    if not CT2_MODEL_DIR:
        return False
    return os.path.isdir(CT2_MODEL_DIR) and os.path.exists(os.path.join(CT2_MODEL_DIR, "model.bin"))


class CT2ModelBundle:
    """Same public interface as ModelBundle (transcribe / transcribe_long),
    so main.py needs zero changes to use this - get_model_bundle() below is
    the only thing that decides which implementation is active.

    Unlike the transformers+peft ModelBundle, faster-whisper's WhisperModel
    already handles chunking/windowing internally for audio longer than 30s
    (it slides its own window and merges segments), so transcribe_long here
    doesn't need the manual chunk loop the PyTorch path uses - it's a plain
    passthrough."""

    def __init__(self, whisper_model, device: str):
        self.model = whisper_model
        self.device = device  # informational only - faster-whisper picked its own device at construction

    def transcribe(self, audio_array: np.ndarray, max_new_tokens: int = None) -> tuple[str, float | None]:
        segments, _info = self.model.transcribe(
            audio_array,
            language="en",
            task="transcribe",
            beam_size=CT2_BEAM_SIZE,
            repetition_penalty=1.3,  # same anti-hallucination setting as the PyTorch path, for comparable behavior
            max_new_tokens=max_new_tokens or MAX_NEW_TOKENS,
        )
        texts = []
        logprobs = []
        for seg in segments:
            if seg.text:
                texts.append(seg.text.strip())
            # avg_logprob is faster-whisper's per-segment equivalent of the
            # PyTorch path's sequences_scores - same "never fake a number"
            # rule: only used if the library actually returned it.
            if getattr(seg, "avg_logprob", None) is not None:
                logprobs.append(seg.avg_logprob)

        text = " ".join(texts).strip()
        confidence_pct: float | None = None
        if logprobs:
            try:
                avg_logprob = sum(logprobs) / len(logprobs)
                confidence_pct = round(min(1.0, math.exp(avg_logprob)) * 100, 1)
            except (ValueError, OverflowError):
                confidence_pct = None
        return text, confidence_pct

    def transcribe_long(self, audio_array: np.ndarray, max_new_tokens: int = None) -> tuple[str, float | None]:
        # faster-whisper handles long audio natively (see class docstring) -
        # this is intentionally the same call as transcribe(), not a
        # separate chunking loop.
        return self.transcribe(audio_array, max_new_tokens=max_new_tokens)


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

# "Model routing... Guided Session: Normal Whisper (fast). Recording
# Analysis / Speech Mirror: Whisper + LoRA adapter." Doing this for real
# means keeping a SECOND full model in memory (a plain, un-adapted Whisper)
# alongside the existing adapter-merged one - there's no way to toggle an
# already merge_and_unload()'d model back to "no adapter" without reloading
# it. That's a genuine extra memory cost (roughly double the model's RAM/
# VRAM footprint), which is exactly the kind of tradeoff that shouldn't be
# silently imposed on every existing deployment. So this is opt-in, off by
# default - existing behavior (one adapter-merged model, used for
# everything) is completely unchanged unless this is explicitly set.
#   export ENABLE_MODEL_ROUTING=1
# Untested against a real GPU/model in this environment (no model weights
# or CUDA available here) - the single-bundle path this defaults to is the
# one that's been running in production; treat the routing path as new and
# verify it on real hardware before relying on it.
ENABLE_MODEL_ROUTING = os.environ.get("ENABLE_MODEL_ROUTING", "").lower() in ("1", "true", "yes")


class ModelBundle:
    def __init__(self, model, processor, device):
        self.model = model
        self.processor = processor
        self.device = device

    def transcribe(self, audio_array: np.ndarray, max_new_tokens: int = None) -> tuple[str, float | None]:
        inputs = self.processor.feature_extractor(
            audio_array, sampling_rate=16000, return_tensors="pt"
        ).input_features.to(self.device)
        with torch.no_grad():
            output = self.model.generate(
                inputs,
                max_new_tokens=max_new_tokens or MAX_NEW_TOKENS,
                num_beams=5,  # beam search instead of greedy (num_beams=1) - the old default
                do_sample=False,  # deterministic decoding, explicit rather than relying on num_beams>1's implicit default
                repetition_penalty=1.3,  # discourages the repetition-loop hallucination pattern
                language="en",
                task="transcribe",
                output_scores=True,
                return_dict_in_generate=True,
            )
        text = self.processor.tokenizer.decode(output.sequences[0], skip_special_tokens=True)

        # Real model confidence for the Recording Analysis screen - the
        # length-normalized log-probability of the beam that was actually
        # picked, converted to a 0-100 pseudo-probability. NOT a fabricated
        # number: if `generate()` didn't return sequence scores (older
        # transformers, or a decoding path that doesn't support it), this
        # stays None and the frontend shows "not available" rather than a
        # made-up figure - same "never fake a number" rule as accuracyPct.
        confidence_pct: float | None = None
        scores = getattr(output, "sequences_scores", None)
        if scores is not None:
            try:
                confidence_pct = round(min(1.0, math.exp(scores[0].item())) * 100, 1)
            except (ValueError, OverflowError, IndexError, TypeError):
                confidence_pct = None

        return text, confidence_pct

    # Whisper's feature extractor pads/truncates every input to a fixed
    # 30-second window - self.transcribe() above silently only "sees" the
    # first 30s of anything longer, which is the actual root cause of
    # "a 2.5 minute recording becomes a few sentences" (Recording Analysis
    # allows long manual recordings; the guided session's short auto-stopped
    # clips were never long enough to hit this). This is the real, honest
    # fix: split into sequential <=30s chunks and transcribe each one, so
    # nothing past the first window is silently dropped.
    #
    # Chunks are non-overlapping (not overlap-and-merge) - simpler and never
    # duplicates a word, at the honest cost that a word spoken exactly on a
    # chunk boundary can occasionally be split oddly. That's a real but much
    # smaller problem than silently discarding most of the recording.
    CHUNK_SECONDS = 30
    SAMPLE_RATE = 16000

    def transcribe_long(self, audio_array: np.ndarray, max_new_tokens: int = None) -> tuple[str, float | None]:
        chunk_len = self.CHUNK_SECONDS * self.SAMPLE_RATE
        total_len = len(audio_array)

        if total_len <= chunk_len:
            # Short recording - identical behavior/cost to before, no
            # chunking overhead for the common (guided-session, short
            # Recording Analysis clip) case.
            return self.transcribe(audio_array, max_new_tokens=max_new_tokens)

        texts: list[str] = []
        confidences: list[float] = []
        for start in range(0, total_len, chunk_len):
            chunk = audio_array[start : start + chunk_len]
            # Whisper's own minimum useful input is a fraction of a second;
            # a trailing sliver shorter than that isn't worth a full
            # generate() call and can produce garbage/hallucinated tokens.
            if len(chunk) < 0.2 * self.SAMPLE_RATE:
                continue
            # Long freeform recordings aren't the short scripted-practice
            # case _estimate_max_new_tokens() was designed for (a short
            # target sentence doesn't imply a short *recording* here) - each
            # chunk gets the full default budget, not one shrunk to match an
            # unrelated target text's word count.
            chunk_text, chunk_conf = self.transcribe(chunk, max_new_tokens=None)
            chunk_text = chunk_text.strip()
            if chunk_text:
                texts.append(chunk_text)
            if chunk_conf is not None:
                confidences.append(chunk_conf)

        full_text = " ".join(texts)
        avg_confidence = round(sum(confidences) / len(confidences), 1) if confidences else None
        return full_text, avg_confidence


# --- Module-level state, populated once by load_model_bundle() at startup ---
_bundle: ModelBundle | None = None  # adapter-merged - used for everything by default
_fast_bundle: ModelBundle | None = None  # plain Whisper, no adapter - only loaded if ENABLE_MODEL_ROUTING
_status = {
    "model_loaded": False,
    "adapter_present": False,
    "adapter_type": None,  # "LoRA" | "DoRA" | None - read from the real config, not guessed
    "error": None,
    "load_seconds": None,
    "model_routing_enabled": ENABLE_MODEL_ROUTING,
    "fast_model_loaded": False,
    # "ctranslate2" once a real CT2 checkpoint is loaded, else
    # "transformers+peft" (the original PyTorch+LoRA path). /health exposes
    # this so you can confirm from the phone/panel which engine actually
    # served a given demo run, rather than assuming.
    "engine": "transformers+peft",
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


def get_model_bundle(fast: bool = False) -> ModelBundle:
    """Returns the already-loaded bundle. Raises clearly if startup hasn't
    completed yet or failed - callers (the API routes) turn this into a 503,
    never a silent lazy-load, so a request can never trigger a multi-second
    model load on the user's time.

    `fast=True` asks for the un-adapted, "Normal Whisper" bundle (the
    Guided Session's model routing target). Falls back to the regular
    adapter bundle - never raises or degrades quality unexpectedly - if
    routing isn't enabled or the fast bundle failed to load; the caller
    always gets a working model, just not necessarily the faster one.
    """
    if fast and _fast_bundle is not None:
        return _fast_bundle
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
    global _bundle, _fast_bundle, _status
    start = time.time()

    # --- CT2 path: takes priority over the transformers+peft path below if
    # CT2_MODEL_DIR is set and looks like a real export. Falls through to
    # the original loading path (not a crash) if the import or load fails -
    # same "never crash-loop the server" philosophy as everywhere else in
    # this file - but DOES surface the failure clearly in _status["error"]
    # so a bad path doesn't silently and invisibly serve the wrong model
    # during a live demo.
    if _ct2_available():
        try:
            from faster_whisper import WhisperModel  # imported lazily - not a hard dependency unless CT2_MODEL_DIR is set

            print(f"[startup] CT2_MODEL_DIR set - loading CTranslate2 checkpoint from {CT2_MODEL_DIR} "
                  f"(compute_type={CT2_COMPUTE_TYPE})...")
            ct2_device = "cuda" if torch.cuda.is_available() else "cpu"
            whisper_model = WhisperModel(CT2_MODEL_DIR, device=ct2_device, compute_type=CT2_COMPUTE_TYPE)
            bundle = CT2ModelBundle(whisper_model, ct2_device)

            print("[startup] Warming up CT2 model with one dummy inference...")
            bundle.transcribe(np.zeros(16000, dtype=np.float32))

            _bundle = bundle
            _status["model_loaded"] = True
            _status["adapter_present"] = True  # the LoRA weights are already merged into this checkpoint by the export step
            _status["adapter_type"] = "LoRA (merged, CT2)"
            _status["engine"] = "ctranslate2"
            _status["error"] = None
            _status["load_seconds"] = round(time.time() - start, 1)
            print(f"[startup] CT2 model ready in {_status['load_seconds']}s.")
            return
        except Exception as e:
            _status["error"] = (
                f"CT2_MODEL_DIR was set ({CT2_MODEL_DIR}) but loading it failed: {e}. "
                "Falling back to the transformers+peft path below - if you wanted the CT2 "
                "model serving this demo, fix this before Saturday, don't assume the fallback matches its latency."
            )
            print("[startup] WARNING:", _status["error"])
            # deliberately no `return` here - falls through to the original path

    elif CT2_MODEL_DIR:
        # Env var was set but doesn't point at a real export (no model.bin
        # found) - this is almost always a typo'd or not-yet-exported path.
        # Surfacing it instead of silently ignoring it, same reasoning as
        # above.
        print(f"[startup] WARNING: CT2_MODEL_DIR={CT2_MODEL_DIR} is set but has no model.bin - "
              "ignoring it and loading the transformers+peft path instead.")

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

        # Model routing (opt-in - see ENABLE_MODEL_ROUTING above): load a
        # SECOND, completely independent copy of the base model before
        # merging the adapter into the first one, so there's a genuine
        # un-adapted "Normal Whisper" available for the Guided Session.
        # Done before the merge below, since merge_and_unload() modifies
        # the base model's weights in place.
        if ENABLE_MODEL_ROUTING:
            try:
                print("[startup] Model routing enabled - loading a second, un-adapted Whisper copy...")
                fast_base = _load_with_local_files_only_fallback(
                    WhisperForConditionalGeneration.from_pretrained, MODEL_NAME
                )
                fast_base.generation_config.language = "en"
                fast_base.generation_config.task = "transcribe"
                fast_base.generation_config.forced_decoder_ids = None
                fast_base.generation_config.suppress_tokens = []
                fast_base.to(device)
                fast_base.eval()
                fast_bundle = ModelBundle(model=fast_base, processor=processor, device=device)
                fast_bundle.transcribe(np.zeros(16000, dtype=np.float32))  # same warmup rationale as below
                _fast_bundle = fast_bundle
                _status["fast_model_loaded"] = True
                print("[startup] Fast (no-adapter) model ready.")
            except Exception as e:
                # Routing is a latency optimization, not a correctness
                # requirement - if the second copy fails to load (e.g. not
                # enough memory for two models), every route still works
                # correctly via the adapter bundle, just without the speed
                # benefit on the Guided Session. Never take the whole
                # server down over this.
                print(f"[startup] WARNING: fast (no-adapter) model failed to load, routing disabled: {e}")
                _status["fast_model_loaded"] = False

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
