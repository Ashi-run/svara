import { useEffect, useRef, useState } from "react";
import { createVolumeAnalyser } from "../../lib/volumeMeter";
import { markPracticeToday } from "../../lib/streaks";
import ConfettiBurst from "../../components/ConfettiBurst";
import Illustration from "../../components/Illustration";

const LAUNCH_THRESHOLD = 0.92; // real, mic-driven - see readVolume() below
const ROUNDS = 3;
const LAUNCH_HOLD_MS = 2200;

/**
 * "Say louder and longer. Rocket climbs. Uses sustained phonation. No
 * sudden bursts." Same real mic-volume primitive as AvatarGame's balloon
 * (lib/volumeMeter.js's RMS reader), not a new/separate detector - but
 * tuned differently on purpose: a slower rise factor than the balloon's,
 * so a short shout doesn't launch it and only genuinely sustained, steady
 * volume gets the rocket to the top. There's no "pop"/fail state here -
 * running out of breath just lets the rocket settle back down, since the
 * goal is encouraging sustained phonation, not punishing a short breath.
 */
export default function RocketLaunch({ onBack }) {
  const [height, setHeight] = useState(0.05);
  const [phase, setPhase] = useState("idle"); // idle | running | launched
  const [round, setRound] = useState(1);
  const [micError, setMicError] = useState(null);

  const analyserRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const firedRef = useRef(false);
  const autoStartRoundRef = useRef(0);

  const loop = () => {
    if (!analyserRef.current) return;
    const vol = analyserRef.current.readVolume();
    setHeight((prev) => {
      const target = Math.min(1, vol * 1.6);
      // Slower catch-up (0.06 vs the balloon's 0.15) is what actually
      // enforces "sustained", not a one-off loud spike - a brief burst
      // decays back down before it can drag the average near the top.
      const next = prev + (target - prev) * 0.06;
      if (!firedRef.current && next >= LAUNCH_THRESHOLD) {
        firedRef.current = true;
        stop();
        setPhase("launched");
        return 1;
      }
      return next;
    });
    rafRef.current = requestAnimationFrame(loop);
  };

  const start = async () => {
    setMicError(null);
    firedRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      analyserRef.current = createVolumeAnalyser(stream);
      setPhase("running");
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      setMicError("Couldn't access the microphone. Check permissions and try again.");
    }
  };

  const stop = () => {
    cancelAnimationFrame(rafRef.current);
    if (analyserRef.current) analyserRef.current.close();
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    analyserRef.current = null;
    streamRef.current = null;
  };

  useEffect(() => () => stop(), []);

  useEffect(() => {
    if (phase !== "idle" || autoStartRoundRef.current === round) return undefined;
    const timer = setTimeout(() => {
      autoStartRoundRef.current = round;
      void start();
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, round]);

  useEffect(() => {
    if (phase !== "launched") return;
    const t = setTimeout(() => {
      if (round >= ROUNDS) {
        markPracticeToday();
        onBack?.();
      } else {
        setRound((r) => r + 1);
        setHeight(0.05);
        setPhase("idle");
      }
    }, LAUNCH_HOLD_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const launched = phase === "launched";
  const running = phase === "running";

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <div className="step-instruction-card" style={{ marginBottom: 4 }}>
        <Illustration name="rocket" zone={null} accentColor="var(--svara-coral)" accentSoft="var(--svara-coral-soft)" size={36} />
        <div>
          <p className="step-instruction-title">Rocket Launch · Round {round} of {ROUNDS}</p>
          <p className="step-instruction-body">
            Take a breath and say "Ahhh" - keep it steady and loud the whole time to launch the
            rocket. A quick shout won't do it; a long, even tone will.
          </p>
        </div>
      </div>

      {micError && <p className="mic-error">{micError}</p>}

      <div className="rocket-stage">
        {launched && <ConfettiBurst count={22} />}
        <div className="rocket-track">
          <div className="rocket-target-line" />
          <div
            className={`rocket-body${launched ? " rocket-launched" : ""}`}
            style={{ bottom: `${8 + height * 260}px` }}
          >
            🚀
          </div>
        </div>
      </div>

      {phase === "idle" && <p className="auto-record-hint">Microphone starts automatically…</p>}
      {running && <p className="auto-record-hint">Keep your voice steady and loud…</p>}
      {launched && <p className="auto-record-hint">Liftoff! 🎉</p>}
    </div>
  );
}
