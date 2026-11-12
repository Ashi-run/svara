"""Validate and fingerprint a pinned PEFT adapter directory."""

import argparse
import hashlib
import json
from pathlib import Path


EXPECTED = {
    "base_model_name_or_path": "openai/whisper-small",
    "r": 32,
    "lora_alpha": 64,
    "lora_dropout": 0.05,
    "target_modules": ["q_proj", "k_proj", "v_proj", "out_proj", "fc1", "fc2"],
    "use_dora": False,
}


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("adapter_dir", type=Path)
    args = parser.parse_args()

    adapter_dir = args.adapter_dir
    config_path = adapter_dir / "adapter_config.json"
    weights_path = adapter_dir / "adapter_model.safetensors"
    if not config_path.is_file():
        parser.error(f"missing {config_path}")
    if not weights_path.is_file():
        parser.error(f"missing {weights_path}")

    with config_path.open(encoding="utf-8") as stream:
        config = json.load(stream)

    print(f"base_model_name_or_path: {config.get('base_model_name_or_path')}")
    print(f"r: {config.get('r')}")
    print(f"lora_alpha: {config.get('lora_alpha')}")
    print(f"lora_dropout: {config.get('lora_dropout')}")
    print(f"target_modules: {config.get('target_modules')}")
    print(f"use_dora: {config.get('use_dora', False)}")
    print(f"sha256: {sha256_file(weights_path)}")
    print(f"file_size_bytes: {weights_path.stat().st_size}")

    failures = []
    for key, expected in EXPECTED.items():
        actual = config.get(key, False if key == "use_dora" else None)
        if key == "target_modules":
            actual = sorted(actual or [])
            expected = sorted(expected)
        if actual != expected:
            failures.append(f"{key} expected {expected!r}, got {actual!r}")
    if failures:
        print("VALIDATION FAILED:")
        for failure in failures:
            print(f"- {failure}")
        return 1

    print("VALIDATION PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())