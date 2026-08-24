# Svara Backend

FastAPI service that serves the target sentence list, accepts recorded audio
uploads, auto-tracks takes, and (once the model checkpoint is in place) runs
inference through the fine-tuned Whisper LoRA adapter.

## Install

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # on Windows: venv\Scripts\activate
pip install -r requirements.txt
```

## Run locally

```bash
uvicorn app.main:app --reload --port 8000
```

The API will be live at `http://127.0.0.1:8000`. Interactive docs at
`http://127.0.0.1:8000/docs`.

## Environment variables

Copy `.env.local.example` to `.env.local` and adjust as needed. `.env.local`
is git-ignored — never commit real paths/secrets.

| Variable        | Default                              | Purpose                              |
|------------------|---------------------------------------|---------------------------------------|
| `STORAGE_DIR`    | `backend/storage`                     | Where audio + tracker CSV are saved   |
| `TRACKER_CSV`    | `<STORAGE_DIR>/dataset.csv`           | Path to the tracker file              |
| `MODEL_PATH`     | `backend/models/whisper-lora-adapter` | Path to the fine-tuned LoRA checkpoint|
| `CORS_ORIGINS`   | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins |

## Tests

```bash
pytest tests/ -v
```

## API contract

| Method | Path                        | Purpose                                   |
|--------|------------------------------|--------------------------------------------|
| GET    | `/api/sentences`             | List target sentences + completion status |
| POST   | `/api/recordings`             | Upload audio for a sentence (multipart)   |
| GET    | `/api/transcribe/{recording_id}` | Run inference on a saved recording    |

See `docs/API_CONTRACT.md` (or the root README) for full request/response shapes.
