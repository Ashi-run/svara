from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import CORS_ORIGINS
from app.sentences_data import SENTENCES
from app.storage import save_recording, completed_sentence_ids, AUDIO_DIR
from app.validation import validate_audio, AudioValidationError
from app.inference import transcribe

app = FastAPI(title="Svara Backend")

# Step 6: CORS so the Vite dev server (different port) can call this API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def hello_world():
    return {"message": "Svara backend is running"}


@app.get("/api/sentences")
def get_sentences():
    """Serve the target sentence/word list with live completion status."""
    done = completed_sentence_ids()
    return [
        {**s, "completed": s["id"] in done}
        for s in SENTENCES
    ]


@app.post("/api/recordings")
async def upload_recording(
    sentence_id: str = Form(...),
    audio: UploadFile = File(...),
):
    """Accept uploaded audio, validate it, auto-generate filename + tracker row."""
    if sentence_id not in {s["id"] for s in SENTENCES}:
        raise HTTPException(status_code=400, detail=f"Unknown sentence_id: {sentence_id}")

    audio_bytes = await audio.read()

    try:
        validate_audio(audio.content_type, audio_bytes)
    except AudioValidationError as e:
        raise HTTPException(status_code=400, detail=str(e))

    ext = "wav" if "wav" in (audio.content_type or "") else (audio.filename.split(".")[-1] if audio.filename else "webm")
    result = save_recording(sentence_id, audio_bytes, ext=ext)

    return {"filename": result["filename"], "saved": True, "take_number": result["take_number"]}


@app.get("/api/transcribe/{recording_id}")
def transcribe_recording(recording_id: str):
    """ML bridge: run a saved recording through the fine-tuned LoRA model."""
    audio_path = AUDIO_DIR / recording_id
    if not audio_path.exists():
        raise HTTPException(status_code=404, detail="Recording not found")
    return transcribe(str(audio_path))
