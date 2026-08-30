"""
Loads openai/whisper-small + your fine-tuned LoRA/DoRA adapter, once, and
reuses it across requests (loading it per-request would be far too slow).

IMPORTANT - the adapter directories in your uploaded project zip
(results/Lora/whisper_cleft_kaggle/lora_run/final_adapter and the DoRA
equivalent) only contain tokenizer/config/README files. The actual weight
file (adapter_model.safetensors) was not present in what you uploaded - it
was almost certainly excluded by whatever "clean" step stripped large files.

Before this will actually work, point ADAPTER_DIR (below, or via the
ADAPTER_DIR environment variable) at a LOCAL copy of your adapter folder
that DOES include adapter_model.safetensors - e.g. copy it down from your
Kaggle output or Google Drive first.
"""

import os
from functools import lru_cache

import numpy as np
import torch
from peft import PeftModel
from transformers import WhisperForConditionalGeneration, WhisperProcessor

MODEL_NAME = "openai/whisper-small"

# Point this at whichever adapter you want the app to serve - LoRA or DoRA.
# Override with: export ADAPTER_DIR=/path/to/final_adapter
ADAPTER_DIR = os.environ.get(
    "ADAPTER_DIR",
    os.path.join(os.path.dirname(__file__), "..", "..", "results", "Lora", "whisper_cleft_kaggle", "lora_run", "final_adapter"),
)

MAX_NEW_TOKENS = int(os.environ.get("MAX_NEW_TOKENS", "200"))


class ModelBundle:
    def __init__(self, model, processor, device):
        self.model = model
        self.processor = processor
        self.device = device

    def transcribe(self, audio_array: np.ndarray) -> str:
        inputs = self.processor.feature_extractor(
            audio_array, sampling_rate=16000, return_tensors="pt"
        ).input_features.to(self.device)
        with torch.no_grad():
            ids = self.model.generate(inputs, max_new_tokens=MAX_NEW_TOKENS)
        return self.processor.tokenizer.decode(ids[0], skip_special_tokens=True)


@lru_cache(maxsize=1)
def get_model_bundle() -> ModelBundle:
    """Loaded once on first request, cached for the life of the server process."""
    device = "cuda" if torch.cuda.is_available() else "cpu"

    if not os.path.isdir(ADAPTER_DIR):
        raise RuntimeError(
            f"ADAPTER_DIR does not exist: {ADAPTER_DIR}\n"
            "Set the ADAPTER_DIR environment variable to a local folder containing "
            "your trained adapter (must include adapter_model.safetensors, not just "
            "the config/tokenizer files)."
        )
    if not os.path.exists(os.path.join(ADAPTER_DIR, "adapter_model.safetensors")) and not os.path.exists(
        os.path.join(ADAPTER_DIR, "adapter_model.bin")
    ):
        raise RuntimeError(
            f"{ADAPTER_DIR} is missing adapter_model.safetensors (or .bin) - "
            "only config/tokenizer files are present. Copy the full adapter folder "
            "from Kaggle/Drive, including the actual weight file, then retry."
        )

    processor = WhisperProcessor.from_pretrained(MODEL_NAME, language="English", task="transcribe")
    base = WhisperForConditionalGeneration.from_pretrained(MODEL_NAME)
    base.generation_config.forced_decoder_ids = None
    base.generation_config.suppress_tokens = []

    peft_model = PeftModel.from_pretrained(base, ADAPTER_DIR)
    merged = peft_model.merge_and_unload()
    merged.to(device)
    merged.eval()

    return ModelBundle(model=merged, processor=processor, device=device)
