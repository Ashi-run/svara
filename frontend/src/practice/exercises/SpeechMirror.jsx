import { useEffect, useRef, useState } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import sentences from "../../mock/sentences.json";

export default function SpeechMirror({ onBack }) {
  const [index, setIndex] = useState(0);
  const [camError, setCamError] = useState(null);
  const [camOn, setCamOn] = useState(false);
  const videoRef = useRef(null);
  const camStreamRef = useRef(null);
  const micStreamRef = useRef(null);
  const recorder = useRecorder();

  const target = sentences[index].text;

  const startCamera = async () => {
    setCamError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      camStreamRef.current = stream;
      setCamOn(true);
    } catch (err) {
      setCamError("Couldn't access the camera. Check permissions and try again.");
    }
  };

  // ROOT CAUSE FIX: srcObject must be assigned AFTER the <video> element
  // actually exists in the DOM. It's conditionally rendered on camOn, and
  // React state updates aren't synchronous - assigning srcObject directly
  // inside startCamera() (before setCamOn(true) has caused a re-render)
  // hits a videoRef that's still null, silently no-ops, and the video
  // element mounts a moment later with no stream ever attached. This
  // effect runs after the element is guaranteed to exist.
  useEffect(() => {
    if (camOn && videoRef.current && camStreamRef.current) {
      videoRef.current.srcObject = camStreamRef.current;
    }
  }, [camOn]);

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

      <ProfessionalRecorder recorder={recorder} mediaStreamRef={micStreamRef} />

      <button onClick={next}>Next word</button>
    </div>
  );
}
