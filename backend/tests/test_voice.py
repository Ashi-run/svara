import io
import numpy as np
import soundfile as sf
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import voice_profile, routes_voice
from app.tts_xtts import XTTSEngine


def tone(seconds=8.0, sr=16000, freq=180.0):
    t = np.arange(int(seconds * sr)) / sr
    buf = io.BytesIO()
    sf.write(buf, (0.4 * np.sin(2 * np.pi * freq * t)).astype("float32"), sr, format="WAV")
    return buf.getvalue()


class FakeEngine:
    calls = []
    def synthesize(self, text, speaker_wav, language="en"):
        FakeEngine.calls.append((text, str(speaker_wav)))
        return tone(1.0, 24000, 220)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(voice_profile, "VOICE_DIR", tmp_path)
    monkeypatch.setenv("TTS_BACKEND", "xtts")
    monkeypatch.setattr(routes_voice, "get_engine", lambda: FakeEngine())
    routes_voice.set_transcriber(lambda b, n: "the snake is lake")
    FakeEngine.calls.clear()
    app = FastAPI(); app.include_router(routes_voice.router)
    return TestClient(app)


def enroll(c, sid="ashi", data=None):
    return c.post("/api/voice/enroll", data={"speaker_id": sid},
                  files={"audio": ("r.wav", data or tone(), "audio/wav")})


def test_enroll_and_status(client):
    r = enroll(client); assert r.status_code == 200, r.text
    assert r.json()["seconds"] >= 6
    assert client.get("/api/voice/ashi").json()["enrolled"] is True
    assert client.get("/api/voice/nobody").json()["enrolled"] is False


def test_enroll_too_short_and_bad_id(client):
    assert enroll(client, data=tone(1.0)).status_code == 400
    assert enroll(client, sid="../evil").status_code in (400, 404)


def test_tts_requires_enrollment(client):
    r = client.post("/api/tts", data={"text": "hello", "speaker_id": "ashi"})
    assert r.status_code == 404


def test_tts_uses_profile(client):
    enroll(client)
    r = client.post("/api/tts", data={"text": "hello world", "speaker_id": "ashi"})
    assert r.status_code == 200 and r.headers["x-voice-backend"] == "xtts"
    audio, sr = sf.read(io.BytesIO(r.content)); assert sr == 24000 and len(audio) > 0
    assert FakeEngine.calls[0][0] == "hello world"


def test_reconstruct_prefers_target_text(client):
    enroll(client)
    r = client.post("/api/reconstruct", data={"speaker_id": "ashi", "target_text": "The snake is long"},
                    files={"audio": ("a.wav", tone(), "audio/wav")})
    assert r.status_code == 200
    assert FakeEngine.calls[0][0] == "The snake is long"
    assert "snake" in r.headers["x-transcript"]


def test_reconstruct_falls_back_to_transcript(client):
    enroll(client)
    r = client.post("/api/reconstruct", data={"speaker_id": "ashi"},
                    files={"audio": ("a.wav", tone(), "audio/wav")})
    assert r.status_code == 200 and FakeEngine.calls[0][0] == "the snake is lake"


def test_echo_backend_flagged(client, monkeypatch):
    monkeypatch.setenv("TTS_BACKEND", "echo"); enroll(client)
    r = client.post("/api/tts", data={"text": "hi", "speaker_id": "ashi"})
    assert r.headers["x-voice-backend"] == "echo"


def test_real_engine_is_available():
    engine = XTTSEngine()
    engine.load()
    assert engine.loaded is True


def test_reconstruct_uses_prompt_match_without_target(client):
    routes_voice.set_prompts(["The snake is long", "Jolly John's got a magic badge"], tau=70)
    enroll(client)
    r = client.post(
        "/api/reconstruct",
        data={"speaker_id": "ashi"},
        files={"audio": ("a.wav", tone(), "audio/wav")},
    )
    assert r.status_code == 200
    assert FakeEngine.calls[0][0] == "The snake is long"
    assert r.headers["x-attempt-matched"] == "1"
    assert float(r.headers["x-match-score"]) >= 70
    routes_voice._matcher = None


def test_match_endpoint(client):
    routes_voice.set_prompts(["swallow sag beg"], tau=80)
    r = client.post(
        "/api/match",
        data={"text": "swalow sag beg", "target_text": "swallow sag beg"},
    )
    assert r.status_code == 200
    assert r.json()["matched"] and r.json()["target_similarity"] > 90
    routes_voice._matcher = None
    assert client.post("/api/match", data={"text": "x"}).status_code == 503


def test_reconstruct_word_level_correction(client):
    pytest.importorskip("symspellpy")
    import json
    from urllib.parse import unquote

    routes_voice.set_transcriber(lambda b, n: "I am waking on a project")
    routes_voice._corrector = None
    enroll(client)
    r = client.post(
        "/api/reconstruct",
        data={"speaker_id": "ashi"},
        files={"audio": ("a.wav", tone(), "audio/wav")},
    )
    assert r.status_code == 200
    assert FakeEngine.calls[0][0] == "I am working on a project"
    edits = json.loads(unquote(r.headers["x-word-edits"]))
    assert edits[0]["original"] == "waking"
    assert edits[0]["corrected"] == "working"

    FakeEngine.calls.clear()
    r = client.post(
        "/api/reconstruct",
        data={"speaker_id": "ashi", "autocorrect": "false"},
        files={"audio": ("a.wav", tone(), "audio/wav")},
    )
    assert FakeEngine.calls[0][0] == "I am waking on a project"
    assert json.loads(unquote(r.headers["x-word-edits"])) == []


def test_correct_endpoint(client):
    pytest.importorskip("symspellpy")
    r = client.post("/api/correct", data={"text": "I am waking on a project"})
    assert r.status_code == 200
    assert r.json()["corrected"] == "I am working on a project"
