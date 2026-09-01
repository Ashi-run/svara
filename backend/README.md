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
- `GET /health` - reports `{ server, model, adapter, ready, adapter_dir, load_seconds, error }`.
  `ready` is `true` only once both the model and adapter are loaded. `/api/transcribe`
  and `/api/reconstruct` return a `503` with a clear message if called before `ready`.

## Model loading - startup, not lazy

The model loads **once**, when the server starts (`@app.on_event("startup")`),
not on the first request. Startup will take a real amount of time the first
time (downloading + loading Whisper-small + merging the adapter + one warmup
inference) - that's expected and only happens once per server process, not
per recording. Watch the terminal: you'll see
`[startup] Loading openai/whisper-small on cpu/cuda...` then
`[startup] Warming up with one dummy inference...` then
`[startup] Ready in N.Ns.`
Only after that line does `/health` report `ready: true`.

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
   A missing adapter no longer crashes the server - it starts fine, but
   `/health` reports `adapter: false` and the two ASR endpoints 503 with a
   clear message until you fix `ADAPTER_DIR` and restart.

## Run

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # or your usual env setup
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Then `GET http://localhost:8000/health` should eventually return
`{"server": true, "model": true, "adapter": true, "ready": true, ...}`.
If `ready` is `false`, check the `error` field and the terminal logs.

**Note on `--reload`:** uvicorn's `--reload` restarts the whole process (and
re-runs startup, including the full model load) whenever it detects a file
change under `app/`. That's expected during development - just don't edit
backend files mid-demo. For a stable demo session, drop `--reload`.

## Note on accuracy scoring

`_char_level_diff()` in `app/main.py` produces the same `{char, status}` shape
the frontend already renders, using a real diff between the target prompt and
the ASR output. This is a **character-level diff, not true phoneme-level
analysis** - your `frontendplan.txt` describes phoneme-level scoring as a
target feature, which needs a forced-alignment/phoneme tool feeding into this
function. Flagged here so this isn't mistaken for something it isn't.
