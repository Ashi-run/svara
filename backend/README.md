# Svara backend

FastAPI server for Whisper transcription, prompt-aware correction, and XTTS
voice-preserving reconstruction. The XTTS `echo` backend is an explicitly
labelled demo passthrough; it is not voice cloning.

## Endpoints

- `POST /api/transcribe` - multipart form (`patientId`, `promptText`, `audio` file)
  -> runs the configured fine-tuned Whisper adapter and returns
  `{ targetText, recognizedText, chars, accuracyPct, erroredSounds }`.
- `POST /api/voice/enroll` - multipart form (`speaker_id`, `audio`) -> saves
  a normalized 3-30 second speaker reference clip.
- `GET/DELETE /api/voice/{speaker_id}` - inspect or remove a voice profile.
- `POST /api/tts` - multipart form (`text`, `speaker_id`) -> XTTS audio in
  the enrolled speaker's voice. Set `TTS_BACKEND=echo` for an explicitly
  labelled demo passthrough.
- `POST /api/reconstruct` - multipart form (`audio`, `speaker_id`,
  optional `target_text`, `autocorrect`) -> Whisper transcript followed by
  prompt matching or conservative word-level correction and XTTS synthesis.
  `X-Voice-Backend`, `X-Transcript`, `X-Corrected-Text`, `X-Match-Score`,
  and `X-Word-Edits` identify the backend and text used.
- `POST /api/match` - multipart form (`text`, optional `target_text`) ->
  closed-set practice-prompt match and similarity score.
- `POST /api/correct` - multipart form (`text`) -> offline word-level
  correction and individual edits.
- `GET /health` - reports `{ server, model, adapter, ready, adapter_dir, load_seconds, error }`.
  `ready` is `true` only once both the model and adapter are loaded. `/api/transcribe`
  and `/api/transcribe` return a `503` with a clear message if called before `ready`.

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

1. **Get a real adapter with weights onto this machine.** The adapter
   directory must include `adapter_config.json` and
   `adapter_model.safetensors`.
2. Pin the backend to it:
   ```bash
   export ADAPTER_DIR=/absolute/path/to/your/final_adapter
   ```
   There is no fallback to older runs. If `ADAPTER_DIR` is missing, invalid,
   or lacks adapter weights, startup fails loudly.
3. Verify the pinned adapter before starting:
   ```bash
   python scripts/check_adapter.py D:/path/to/the/pinned/adapter
   ```
   The command requires the expected UltraSuite LoRA configuration:
   `r=32`, `lora_alpha=64`, `lora_dropout=0.05`,
   `target_modules=[q_proj,k_proj,v_proj,out_proj,fc1,fc2]`, and
   `use_dora=false`. It prints the adapter metadata, SHA-256 hash, and file
   size, and exits non-zero when any requirement fails.

The checked-in adapters are older r=8/q-v runs and do not pass that paper
configuration check. They can be used for a temporary demo, but must not be
described as the evaluated r=32 adapter.

## Run

### Windows PowerShell

Run these commands from `D:\Capstone\svara\backend`. Calling `uvicorn`
directly can select a global Python installation instead of this project's
environment and produce `ModuleNotFoundError: No module named 'av'`.

```powershell
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m pip install -r requirements-xtts.txt
.\venv\Scripts\python.exe -m pip install -r requirements-correct.txt
# Temporary local demo using the available r=8 LoRA adapter:
$env:ADAPTER_DIR = (Resolve-Path ..\results\adapters\ultrasuite_lora).Path
# Replace the path above with the downloaded r=32 adapter for the paper build.
$env:COQUI_TOS_AGREED = "1"
$env:XTTS_PRELOAD = "1"
$env:XTTS_DEVICE = "cpu"   # use cuda when a compatible GPU is available
$env:TTS_BACKEND = "xtts"
# Set to 0 to disable free-speech word correction.
# $env:TEXT_CORRECT = "0"
# Optional if FFmpeg was installed in a custom location:
# $env:FFMPEG_BIN = "C:\path\to\ffmpeg\bin"
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### macOS/Linux

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install -r requirements-xtts.txt
pip install -r requirements-correct.txt
export ADAPTER_DIR="$PWD/ADAPTER_DIR"
export COQUI_TOS_AGREED=1
export XTTS_PRELOAD=1
export XTTS_DEVICE=cpu
export TTS_BACKEND=xtts
python -m uvicorn app.main:app --reload --port 8000
cd D:\Capstone\svara\frontend
npm run dev```

Decoding defaults are configurable through `LANGUAGE`, `TASK`, `NUM_BEAMS`,
`REPETITION_PENALTY`, and `MAX_NEW_TOKENS`; the defaults are English
transcription, `num_beams=5`, `repetition_penalty=1.1`, and
`max_new_tokens=48`. Model routing is disabled by default.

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
