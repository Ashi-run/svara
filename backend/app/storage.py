"""
Handles saving audio files, auto-generating filenames, and maintaining
dataset.csv (the tracker) automatically -- replaces manual matching.
"""
import csv
import re
from datetime import datetime, timezone
from pathlib import Path

from app.config import STORAGE_DIR, TRACKER_CSV

AUDIO_DIR = STORAGE_DIR / "audio"
TRACKER_FIELDS = ["filename", "sentence_id", "take_number", "recorded_at"]


def _slug(sentence_id: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]", "", sentence_id)


def _ensure_tracker():
    if not TRACKER_CSV.exists():
        with open(TRACKER_CSV, "w", newline="") as f:
            csv.DictWriter(f, fieldnames=TRACKER_FIELDS).writeheader()


def next_take_number(sentence_id: str) -> int:
    """Auto-increment take_number when the same sentence is recorded again."""
    _ensure_tracker()
    takes = [
        int(row["take_number"])
        for row in csv.DictReader(open(TRACKER_CSV))
        if row["sentence_id"] == sentence_id
    ]
    return max(takes, default=0) + 1


def build_filename(sentence_id: str, take_number: int, ext: str = "wav") -> str:
    return f"{_slug(sentence_id)}_take{take_number}.{ext}"


def save_recording(sentence_id: str, audio_bytes: bytes, ext: str = "wav") -> dict:
    """Auto-generate filename, save audio, append a tracker row."""
    take_number = next_take_number(sentence_id)
    filename = build_filename(sentence_id, take_number, ext)

    with open(AUDIO_DIR / filename, "wb") as f:
        f.write(audio_bytes)

    _ensure_tracker()
    with open(TRACKER_CSV, "a", newline="") as f:
        csv.DictWriter(f, fieldnames=TRACKER_FIELDS).writerow({
            "filename": filename,
            "sentence_id": sentence_id,
            "take_number": take_number,
            "recorded_at": datetime.now(timezone.utc).isoformat(),
        })

    return {"filename": filename, "take_number": take_number}


def completed_sentence_ids() -> set:
    if not TRACKER_CSV.exists():
        return set()
    return {row["sentence_id"] for row in csv.DictReader(open(TRACKER_CSV))}
