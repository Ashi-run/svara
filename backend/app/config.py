"""
Environment-driven configuration.

Reads from a .env file (or real environment variables) instead of
hardcoding paths, so storage/model locations aren't baked into the code.
"""
import os
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass  # python-dotenv is optional; real env vars still work without it

BASE_DIR = Path(__file__).resolve().parent.parent

STORAGE_DIR = Path(os.getenv("STORAGE_DIR", BASE_DIR / "storage"))
TRACKER_CSV = Path(os.getenv("TRACKER_CSV", STORAGE_DIR / "dataset.csv"))
MODEL_PATH = os.getenv("MODEL_PATH", str(BASE_DIR / "models" / "whisper-lora-adapter"))
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")

STORAGE_DIR.mkdir(parents=True, exist_ok=True)
(STORAGE_DIR / "audio").mkdir(parents=True, exist_ok=True)
