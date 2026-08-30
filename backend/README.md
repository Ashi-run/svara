# Svara backend

FastAPI server implementing the two endpoints `frontend/src/lib/api.js` already
expects to call once mocking is switched off.

## Endpoints

- `POST /api/transcribe` - multipart form (`patientId`, `promptText`, `audio` file)
  -> runs your fine-tuned Whisper (LoRA or DoRA) and returns
  `{ targetText, recognizedText, chars, accuracyPct, erroredSounds }`,
  matching the exact shape `mockRecognize()` returns today.
- `POST /api/reconstruct` - multipart form (`audio` file only) -> the Voice
  Reconstruction feature. Runs the same real ASR model to transcribe the
  recording (`X-Recognized-Text` header, real), then returns audio. **The
  audio itself is currently a STUB** (`X-Reconstruction-Status: stub`
  header) - it's your original recording echoed back, NOT synthesized
  speech, because voice conversion/cloning (Chatterbox) hasn't been built
  yet. Swap the body of `reconstruct()` in `app/main.py` for a real
  Chatterbox call when that's ready.
- `POST /api/tts` - multipart form (`audio` file) -> **stub**, echoes the
  audio back unchanged. Used by the existing Patient App playback screen -
  kept separate from `/api/reconstruct` so the two features can evolve
  independently.
- `GET /health` - basic liveness check.

## Before running this

1. **Get a real adapter with weights onto this machine.** The zip you sent
   only had adapter *config* files, not the actual trained weights
   (`adapter_model.safetensors`). Copy your full `final_adapter` folder down
   from Kaggle output or Drive - it must include that weight file.
2. Point the backend at it:
   ```bash
   export ADAPTER_DIR=/absolute/path/to/your/final_adapter
   ```
   If you skip this, it defaults to looking under
   `results/Lora/whisper_cleft_kaggle/lora_run/final_adapter` relative to this
   repo - which, from what you uploaded, does NOT currently have weights in it.

## Run

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # or your usual env setup
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Then `GET http://localhost:8000/health` should return `{"ok": true}`.

## Note on accuracy scoring

`_char_level_diff()` in `app/main.py` produces the same `{char, status}` shape
the frontend already renders, using a real diff between the target prompt and
the ASR output. This is a **character-level diff, not true phoneme-level
analysis** - your `frontendplan.txt` describes phoneme-level scoring as a
target feature, which needs a forced-alignment/phoneme tool feeding into this
function. Flagged here so this isn't mistaken for something it isn't.
