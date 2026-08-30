import { useEffect, useRef, useState } from "react";
import { createNasalityAnalyser } from "../../lib/nasalanceProxy";

export default function HypernasalityMeter({ onBack }) {
  const [level, setLevel] = useState(0);
  const [running, setRunning] = useState(false);
  const [micError, setMicError] = useState(null);

  const analyserRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const loop = () => {
    if (analyserRef.current) {
      setLevel(analyserRef.current.readEstimate());
    }
    rafRef.current = requestAnimationFrame(loop);
  };

  const start = async () => {
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      analyserRef.current = createNasalityAnalyser(stream);
      setRunning(true);
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      setMicError("Couldn't access the microphone. Check permissions and try again.");
    }
  };

  const stop = () => {
    cancelAnimationFrame(rafRef.current);
    if (analyserRef.current) analyserRef.current.close();
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    analyserRef.current = null;
    streamRef.current = null;
    setRunning(false);
    setLevel(0);
  };

  useEffect(() => () => stop(), []);

  const color =
    level < 33 ? "#3e6b64" : level < 66 ? "#e0a94a" : "#c1604a";

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Hypernasality Indicator</h2>

      <div className="disclaimer-box">
        <strong>Not a diagnostic measurement.</strong> A single microphone can't reliably
        separate nasal from oral sound the way a clinical nasometer can. This is a rough,
        indicative estimate only — use it as a practice cue, not a clinical result.
      </div>

      <p className="exercise-sub">
        Try saying words with p, b, t, or d sounds ("puppy", "teddy bear") and watch how the
        meter responds.
      </p>

      <div className="meter-wrap">
        <div className="meter-track">
          <div
            className="meter-fill"
            style={{ width: `${level}%`, background: color }}
          />
        </div>
        <span className="meter-value" style={{ color }}>
          {level}
        </span>
      </div>

      {micError && <p className="mic-error">{micError}</p>}

      {!running ? (
        <button onClick={start}>Start live indicator</button>
      ) : (
        <button className="stop-btn" onClick={stop}>
          Stop
        </button>
      )}
    </div>
  );
}
