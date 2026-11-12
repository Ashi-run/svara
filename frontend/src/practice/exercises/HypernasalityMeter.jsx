import { useEffect, useRef, useState } from "react";
import { createNasalityAnalyser } from "../../lib/nasalanceProxy";
import Illustration from "../../components/Illustration";

export default function HypernasalityMeter({ onBack }) {
  const [level, setLevel] = useState(0);
  const [running, setRunning] = useState(false);
  const [micError, setMicError] = useState(null);

  const analyserRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const autoStartAttemptedRef = useRef(false);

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

  useEffect(() => {
    if (autoStartAttemptedRef.current || running) return undefined;
    const timer = setTimeout(() => {
      autoStartAttemptedRef.current = true;
      void start();
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // Deliberately NOT color-coded by level (no green/yellow/yellow/red) - the
  // redesign doc specifically warns that traffic-light colors on a
  // medical-adjacent reading look authoritative even with a disclaimer.
  // One neutral color throughout; only the wording changes, and the
  // wording never claims a diagnostic interpretation.
  const NEUTRAL_COLOR = "#6b6862";
  const statusMessage =
    level < 33
      ? "Signal pattern currently low — insufficient confidence to say more than that."
      : level < 66
        ? "Signal pattern is mixed — not intended for diagnosis."
        : "Signal pattern currently high — requires professional interpretation, not a diagnosis.";

  // Semicircular gauge: a fixed background arc and a foreground arc that
  // fills via stroke-dasharray as `level` changes, plus a dot marking the
  // current position - same neutral color regardless of reading.
  const R = 80;
  const ARC_LENGTH = Math.PI * R;
  const pct = Math.max(0, Math.min(100, level));
  const dashOffset = ARC_LENGTH * (1 - pct / 100);
  const angleRad = ((180 - (pct / 100) * 180) * Math.PI) / 180;
  const dotX = 100 + R * Math.cos(angleRad);
  const dotY = 100 - R * Math.sin(angleRad);

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 2 }}>
        <Illustration name="hypernasal" zone={null} accentColor="var(--svara-sky)" accentSoft="var(--svara-sky-soft)" size={36} />
        <h2 style={{ margin: 0 }}>Nasal Resonance Indicator</h2>
      </div>

      <div className="disclaimer-box">
        <strong>Not intended for diagnosis.</strong> A single phone microphone can't reliably
        separate nasal from oral sound the way a clinical nasometer can. This is a rough
        signal pattern only, meant for a clinician's professional interpretation — it is not
        a clinical judgment on its own.
      </div>

      <p className="exercise-sub">
        Try saying words with p, b, t, or d sounds ("puppy", "teddy bear") and watch how the
        signal responds.
      </p>

      <svg viewBox="0 0 200 110" className="meter-gauge" role="img" aria-label={`Signal reading: ${Math.round(level)}`}>
        <path d="M20,100 A80,80 0 0,1 180,100" fill="none" stroke="#e3dfd6" strokeWidth="14" strokeLinecap="round" />
        <path
          d="M20,100 A80,80 0 0,1 180,100"
          fill="none"
          stroke={NEUTRAL_COLOR}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={ARC_LENGTH}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 0.15s linear" }}
        />
        <circle cx={dotX} cy={dotY} r="7" fill={NEUTRAL_COLOR} />
        <text x="100" y="95" textAnchor="middle" fontSize="22" fontWeight="600" fill="currentColor">
          {Math.round(level)}
        </text>
      </svg>
      {running && (
        <p className="exercise-sub" style={{ textAlign: "center", marginTop: -4 }}>
          {statusMessage}
        </p>
      )}

      {micError && <p className="mic-error">{micError}</p>}

      {!running ? (
        <p className="auto-record-hint">Microphone starts automatically…</p>
      ) : (
        <button className="stop-btn" onClick={stop}>
          Stop
        </button>
      )}
    </div>
  );
}
