import io
import wave

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def make_wav_bytes(duration_seconds=0.5, framerate=16000):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(framerate)
        w.writeframes(b"\x00\x00" * int(framerate * duration_seconds))
    return buf.getvalue()


def test_get_sentences_shape():
    resp = client.get("/api/sentences")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) > 0
    for item in data:
        assert {"id", "text", "category", "completed"} <= item.keys()


def test_upload_recording_success():
    wav_bytes = make_wav_bytes()
    resp = client.post(
        "/api/recordings",
        data={"sentence_id": "s001"},
        files={"audio": ("test.wav", wav_bytes, "audio/wav")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["saved"] is True
    assert body["take_number"] >= 1
    assert body["filename"].startswith("s001_take")


def test_upload_recording_bad_sentence_id():
    wav_bytes = make_wav_bytes()
    resp = client.post(
        "/api/recordings",
        data={"sentence_id": "not-a-real-id"},
        files={"audio": ("test.wav", wav_bytes, "audio/wav")},
    )
    assert resp.status_code == 400


def test_upload_recording_empty_audio_rejected():
    resp = client.post(
        "/api/recordings",
        data={"sentence_id": "s001"},
        files={"audio": ("test.wav", b"", "audio/wav")},
    )
    assert resp.status_code == 400
