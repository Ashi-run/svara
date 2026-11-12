# Wiring into backend/app/main.py

1. DELETE the existing `/api/tts` and `/api/reconstruct` handlers (the echo stubs) — the new router defines both; duplicates will shadow each other.
2. Add near the other imports / after `app = FastAPI(...)`:

```python
from .routes_voice import router as voice_router, set_transcriber
app.include_router(voice_router)
set_transcriber(lambda data, filename: <YOUR_EXISTING_TRANSCRIBE_FN>(data, filename))
```
   `<YOUR_EXISTING_TRANSCRIBE_FN>` must take raw audio bytes and return the transcript string
   (the same decode + Whisper call that `/api/transcribe` uses). I could not see main.py's body,
   so adapt that one line.
3. Make sure CORS `expose_headers` includes `X-Voice-Backend, X-Transcript, X-Corrected-Text`
   if your CORS middleware is strict (the routes also send Access-Control-Expose-Headers).
4. Env: `COQUI_TOS_AGREED=1`, optional `XTTS_DEVICE=cuda`, `TTS_BACKEND=echo` for demos without XTTS.
5. Run: `pip install -r requirements-xtts.txt`, then `pytest backend/tests/test_voice.py`.

# Frontend
Set `VITE_API_BASE` in `frontend/.env` to the same URL api.js uses, then render
`<VoiceCloneReplay recording={blob} targetText={sentence} />` in VoiceReconstruction.jsx
after the ASR result, and remove the "not implemented" notice.
