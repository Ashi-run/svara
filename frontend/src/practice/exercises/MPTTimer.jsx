import { useEffect, useRef, useState } from "react";
import { markPracticeToday } from "../../lib/streaks";
import Illustration from "../../components/Illustration";

// Typical MPT reference ranges (seconds) — approximate, for context only.
// Real clinical norms vary by age/sex; this is illustrative, not diagnostic.
const REFERENCE_RANGE = { min: 7, max: 15 };

export default function MPTTimer({ onBack }) {
  const [status, setStatus] = useState("idle"); // idle | recording | done
  const [elapsedMs, setElapsedMs] = useState(0);
  const [bestMs, setBestMs] = useState(null);
  const [micError, setMicError] = useState(null);

  const streamRef = useRef(null);
  const startTimeRef = useRef(null);
  const rafRef = useRef(null);
  const autoStartAttemptedRef = useRef(false);

  const tick = () => {
    setElapsedMs(Date.now() - startTimeRef.current);
    rafRef.current = requestAnimationFrame(tick);
  };

  const start = async () => {
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      startTimeRef.current = Date.now();
      setElapsedMs(0);
      setStatus("recording");
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setMicError("Couldn't access the microphone. Check permissions and try again.");
    }
  };

  const stop = () => {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStatus("done");
    setBestMs((prev) => (prev === null ? elapsedMs : Math.max(prev, elapsedMs)));
    markPracticeToday();
  };

  const reset = () => {
    setStatus("idle");
    setElapsedMs(0);
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(rafRef.current);
      // Previously only cancelled the animation frame - if the component
      // unmounted mid-recording (navigating away while holding "Ahhh"), the
      // microphone stream was never released and kept recording silently
      // in the background.
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    },
    []
  );

  useEffect(() => {
    if (autoStartAttemptedRef.current || status !== "idle") return undefined;
    const timer = setTimeout(() => {
      autoStartAttemptedRef.current = true;
      void start();
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const seconds = (elapsedMs / 1000).toFixed(1);
  const bestSeconds = bestMs !== null ? (bestMs / 1000).toFixed(1) : null;

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 2 }}>
        <Illustration name="breathing" zone="warmup" size={36} />
        <h2 style={{ margin: 0 }}>Sustained Vowel Timer</h2>
      </div>
      <p className="exercise-sub">
        Take a deep breath, then hold "Ahhh" for as long as you comfortably can. This measures
        breath support and velopharyngeal closure.
      </p>

      {micError && <p className="mic-error">{micError}</p>}

      <div className="mpt-display">
        <span className="mpt-time">{seconds}s</span>
        {status === "recording" && <span className="mpt-live-dot">● holding</span>}
      </div>

      {bestSeconds !== null && (
        <p className="mpt-best">Best this session: {bestSeconds}s</p>
      )}

      <p className="mpt-reference">
        Typical reference range: {REFERENCE_RANGE.min}–{REFERENCE_RANGE.max}s (varies by age —
        illustrative only, not a clinical norm).
      </p>

      {status === "idle" && <p className="auto-record-hint">Microphone starts automatically…</p>}
      {status === "recording" && (
        <button className="stop-btn" onClick={stop}>
          Stop
        </button>
      )}
      {status === "done" && (
        <button className="retake-btn" onClick={reset}>
          Try again
        </button>
      )}
    </div>
  );
}
