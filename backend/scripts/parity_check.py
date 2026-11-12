"""Compare the running app's transcription with a recorded CSV prediction."""

import argparse
import csv
import io
import json
import mimetypes
import os
import sys
import urllib.request
import uuid
from pathlib import Path


def _multipart(fields: dict[str, str], file_path: Path) -> tuple[bytes, str]:
    boundary = f"----svara-{uuid.uuid4().hex}"
    body = io.BytesIO()
    for name, value in fields.items():
        body.write(f"--{boundary}\r\n".encode())
        body.write(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode())
        body.write(value.encode())
        body.write(b"\r\n")
    body.write(f"--{boundary}\r\n".encode())
    body.write(
        f'Content-Disposition: form-data; name="audio"; filename="{file_path.name}"\r\n'
        f"Content-Type: {mimetypes.guess_type(file_path.name)[0] or 'audio/wav'}\r\n\r\n".encode()
    )
    body.write(file_path.read_bytes())
    body.write(f"\r\n--{boundary}--\r\n".encode())
    return body.getvalue(), f"multipart/form-data; boundary={boundary}"


def _resolve_audio(csv_path: str, wav_root: Path | None) -> Path | None:
    candidate = Path(csv_path)
    if candidate.is_file():
        return candidate
    if wav_root:
        candidate = wav_root / Path(csv_path).name
        if candidate.is_file():
            return candidate
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--csv",
        type=Path,
        default=Path("results/ultrasuite_results_package/predictions_lora_test.csv"),
    )
    parser.add_argument("--wav-root", type=Path, help="Directory containing the test WAV files.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--limit", type=int, default=10)
    args = parser.parse_args()

    if not args.csv.is_file():
        parser.error(f"CSV not found: {args.csv}")

    rows = list(csv.DictReader(args.csv.open(encoding="utf-8", newline="")))
    selected = rows[: args.limit]
    missing = [
        row["wav_path"]
        for row in selected
        if _resolve_audio(row["wav_path"], args.wav_root) is None
    ]
    if missing:
        print("Missing local WAV files. Supply --wav-root or restore the UltraSuite audio dataset:", file=sys.stderr)
        for path in missing:
            print(f"- {path}", file=sys.stderr)
        return 2

    matches = 0
    endpoint = f"{args.base_url.rstrip('/')}/api/transcribe"
    for index, row in enumerate(selected, 1):
        audio_path = _resolve_audio(row["wav_path"], args.wav_root)
        assert audio_path is not None
        body, content_type = _multipart({"patientId": "parity-check"}, audio_path)
        request = urllib.request.Request(
            endpoint,
            data=body,
            headers={"Content-Type": content_type},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=300) as response:
                result = json.load(response)
        except Exception as exc:
            print(f"request failed for {audio_path}: {exc}", file=sys.stderr)
            return 1
        app_text = result.get("recognizedText", "")
        csv_text = row.get("predicted_text", "")
        matched = app_text.strip() == csv_text.strip()
        matches += matched
        print(f"{index}. {audio_path.name}")
        print(f"   app: {app_text}")
        print(f"   csv: {csv_text}")
        print(f"   match: {matched}")

    print(f"matches: {matches}/{len(selected)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
