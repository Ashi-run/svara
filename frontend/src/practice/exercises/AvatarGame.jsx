import { useEffect, useRef, useState } from "react";
import { createVolumeAnalyser } from "../../lib/volumeMeter";

const POP_THRESHOLD = 0.9;
const TARGET_SIZE = 0.75;

export default function AvatarGame({ onBack, embedded = false, onContinue }) {
  const [size, setSize] = useState(0.15);
  const [running, setRunning] = useState(false);
  const [popped, setPopped] = useState(false);
  const [reached, setReached] = useState(false);
  const [micError, setMicError] = useState(null);

  const analyserRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const loop = () => {
    if (!analyserRef.current) return;
    const vol = analyserRef.current.readVolume();
    setSize((prev) => {
      // sustained voice inflates the balloon; silence lets it slowly deflate
      const target = Math.min(1, 0.15 + vol * 1.8);
      const next = prev + (target - prev) * 0.15;
      if (next >= POP_THRESHOLD) {
        setPopped(true);
        stop();
        return 0.15;
      }
      if (next >= TARGET_SIZE) setReached(true);
      return next;
    });
    rafRef.current = requestAnimationFrame(loop);
  };

  const start = async () => {
    setMicError(null);
    setPopped(false);
    setReached(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      analyserRef.current = createVolumeAnalyser(stream);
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
  };

  useEffect(() => () => stop(), []);

  const radius = 20 + size * 90;

  if (embedded) {
    return (
      <>
        <h2>Voice Balloon</h2>
        <p className="exercise-sub">
          Say "Ahhh" with steady volume to inflate the balloon. Reach the target line without
          popping it!
        </p>

        {micError && <p className="mic-error">{micError}</p>}

        <div className="balloon-stage">
          <div className="target-line" style={{ bottom: `${20 + TARGET_SIZE * 90}px` }} />
          <div
            className="balloon"
            style={{
              width: radius * 2,
              height: radius * 2 * 1.15,
              background: popped ? "#c1604a" : "#3e6b64",
            }}
          />
          {popped && <p className="balloon-msg pop">Pop! Try a steadier breath next time.</p>}
          {reached && !popped && <p className="balloon-msg win">Target reached! 🎈</p>}
        </div>

        {!running ? (
          <button onClick={start}>Start</button>
        ) : (
          <button className="stop-btn" onClick={stop}>
            Stop
          </button>
        )}

        {reached && !running && onContinue && (
          <button className="recorder-btn recorder-btn-primary" style={{ marginTop: 10 }} onClick={onContinue}>
            Continue
          </button>
        )}
      </>
    );
  }

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Voice Balloon</h2>
      <p className="exercise-sub">
        Say "Ahhh" with steady volume to inflate the balloon. Reach the target line without
        popping it!
      </p>

      {micError && <p className="mic-error">{micError}</p>}

      <div className="balloon-stage">
        <div className="target-line" style={{ bottom: `${20 + TARGET_SIZE * 90}px` }} />
        <div
          className="balloon"
          style={{
            width: radius * 2,
            height: radius * 2 * 1.15,
            background: popped ? "#c1604a" : "#3e6b64",
          }}
        />
        {popped && <p className="balloon-msg pop">Pop! Try a steadier breath next time.</p>}
        {reached && !popped && <p className="balloon-msg win">Target reached! 🎈</p>}
      </div>

      {!running ? (
        <button onClick={start}>Start</button>
      ) : (
        <button className="stop-btn" onClick={stop}>
          Stop
        </button>
      )}
    </div>
  );
}
