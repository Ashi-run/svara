import { useEffect, useRef, useState } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import sentences from "../../mock/sentences.json";

export default function SpeechMirror({ onBack }) {
  const [index, setIndex] = useState(0);
  const [camError, setCamError] = useState(null);
  const [camOn, setCamOn] = useState(false);
  const videoRef = useRef(null);
  const camStreamRef = useRef(null);
  const recorder = useRecorder();

  const target = sentences[index].text;

  const startCamera = async () => {
    setCamError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
      });
      camStreamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCamOn(true);
    } catch (err) {
      setCamError("Couldn't access the camera. Check permissions and try again.");
    }
  };

  const stopCamera = () => {
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
    setCamOn(false);
  };

  useEffect(() => () => stopCamera(), []);

  const next = () => {
    recorder.reset();
    setIndex((i) => (i + 1) % sentences.length);
  };

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Speech Mirror</h2>
      <p className="exercise-sub">
        Watch your lip, jaw, and mouth placement in the camera while you say the target word.
      </p>

      <div className="mirror-frame">
        {camOn ? (
          <video ref={videoRef} autoPlay playsInline muted className="mirror-video" />
        ) : (
          <div className="mirror-placeholder">Camera off</div>
        )}
      </div>

      {camError && <p className="mic-error">{camError}</p>}

      {!camOn ? (
        <button onClick={startCamera}>Turn on camera</button>
      ) : (
        <button className="rerecord-btn" onClick={stopCamera}>
          Turn off camera
        </button>
      )}

      <div className="sentence-card" style={{ marginTop: 16 }}>
        <span className="sentence-label">Say this out loud</span>
        <p className="sentence-text">{target}</p>
      </div>

      {recorder.micError && <p className="mic-error">{recorder.micError}</p>}

      {recorder.status === "idle" && <button onClick={recorder.start}>● Start recording</button>}
      {recorder.status === "recording" && (
        <button className="stop-btn" onClick={recorder.stop}>
          Stop
        </button>
      )}
      {recorder.status === "recorded" && recorder.audioURL && (
        <div className="recorded-preview">
          <audio src={recorder.audioURL} controls />
        </div>
      )}

      <button onClick={next}>Next word</button>
    </div>
  );
}
