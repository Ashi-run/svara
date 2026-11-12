import { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { createVolumeAnalyser } from "../../lib/volumeMeter";
import Illustration from "../../components/Illustration";
import ConfettiBurst from "../../components/ConfettiBurst";

const POP_THRESHOLD = 0.9;
const TARGET_SIZE = 0.75;
// "Hold the success state visible for 5-6 seconds before auto-continuing,
// confetti included" - was 1500ms, which barely gave a celebratory feel
// before yanking the patient into the next step.
const SUCCESS_ADVANCE_MS = 5500;
const POP_RETRY_MS = 1400;
const MAX_POP_RETRIES = 1;

/**
 * BUG FIX (reported): reaching the target used to only set a `reached`
 * flag while the balloon kept "running" - the Continue button's render
 * condition was `reached && !running`, which is never true on the success
 * path (nothing ever calls stop() when the target is reached, only when it
 * pops). The result: "Target reached!" shows, the balloon slowly deflates
 * with nothing to tap, and the session is stuck on Step 1 forever.
 *
 * Fixed with an explicit phase state machine instead of three loosely
 * related booleans:
 *   idle -> running -> success -> (auto-advance after SUCCESS_ADVANCE_MS)
 *                    -> popped  -> (auto-retry once, then auto-advance
 *                                   anyway rather than blocking the whole
 *                                   session on breath-control precision)
 * Both success and pop now call stop() themselves and drive the next step
 * automatically - there is no state where the user has nothing to do and
 * nothing is happening.
 */
export default function AvatarGame({ onBack, embedded = false, onContinue }) {
  const [size, setSize] = useState(0.15);
  const [phase, setPhase] = useState("idle"); // idle | running | success | popped
  const [micError, setMicError] = useState(null);

  const analyserRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const outcomeFiredRef = useRef(false); // guards against double-firing within one rAF tick
  const popRetriesRef = useRef(0);
  const autoStartAttemptedRef = useRef(false);

  const loop = () => {
    if (!analyserRef.current) return;
    const vol = analyserRef.current.readVolume();
    setSize((prev) => {
      // sustained voice inflates the balloon; silence lets it slowly deflate
      const target = Math.min(1, 0.15 + vol * 1.8);
      const next = prev + (target - prev) * 0.15;

      if (!outcomeFiredRef.current && next >= POP_THRESHOLD) {
        outcomeFiredRef.current = true;
        stop();
        setPhase("popped");
        return 0.15;
      }
      if (!outcomeFiredRef.current && next >= TARGET_SIZE) {
        outcomeFiredRef.current = true;
        stop();
        setPhase("success");
        // Snap exactly to the target line rather than whatever this
        // frame's overshoot happened to be ("the balloon should stop
        // exactly at the target line") - `next` can be a hair past
        // TARGET_SIZE depending on the frame it crossed the threshold on.
        return TARGET_SIZE;
      }
      return next;
    });
    rafRef.current = requestAnimationFrame(loop);
  };

  const start = async () => {
    setMicError(null);
    outcomeFiredRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      analyserRef.current = createVolumeAnalyser(stream);
      setPhase("running");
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
  };

  useEffect(() => () => stop(), []);

  useEffect(() => {
    if (phase !== "idle") return undefined;
    if (autoStartAttemptedRef.current) return undefined;
    const timer = setTimeout(() => {
      autoStartAttemptedRef.current = true;
      void start();
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Auto-advance on success; auto-retry once on pop, then move on anyway -
  // this is what actually fixes the "stuck on Step 1" bug: something
  // always happens next without the user needing to find a button.
  useEffect(() => {
    if (phase === "success") {
      const t = setTimeout(() => onContinue?.(), SUCCESS_ADVANCE_MS);
      return () => clearTimeout(t);
    }
    if (phase === "popped") {
      if (popRetriesRef.current < MAX_POP_RETRIES) {
        popRetriesRef.current += 1;
        const t = setTimeout(() => {
          setSize(0.15);
          start();
        }, POP_RETRY_MS);
        return () => clearTimeout(t);
      }
      // Already retried once and popped again - don't block the session
      // on breath-control precision; move on with an honest message.
      const t = setTimeout(() => onContinue?.(), POP_RETRY_MS + 300);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const radius = 20 + size * 90;
  const running = phase === "running";
  const success = phase === "success";
  const popped = phase === "popped";
  const willRetryPop = popped && popRetriesRef.current <= MAX_POP_RETRIES;

  const stage = (
    <div className="balloon-stage" style={{ position: "relative" }}>
      {success && <ConfettiBurst count={16} />}
      <div className="target-line" style={{ bottom: `${20 + TARGET_SIZE * 90}px` }} />
      <div
        className={`balloon${success ? " balloon-success-bounce" : ""}`}
        style={{
          width: radius * 2,
          height: radius * 2 * 1.15,
          background: popped ? "var(--svara-coral)" : success ? "var(--svara-emerald)" : "var(--zone-warmup)",
        }}
      />
      {popped && (
        <p className="balloon-msg pop">
          {willRetryPop ? "Pop! Let's try that once more." : "Pop! That's okay — moving on."}
        </p>
      )}
      {success && (
        <p className="balloon-msg win" style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "center" }}>
          <CheckCircle2 className="w-5 h-5" style={{ color: "var(--svara-emerald)" }} />
          Great! Warm-up complete.
        </p>
      )}
    </div>
  );

  if (embedded) {
    return (
      <div data-zone="warmup">
        <div className="step-instruction-card">
          <span className="step-instruction-icon">
            <Illustration name="breathing" zone="warmup" size={36} />
          </span>
          <div>
            <p className="step-instruction-title">Deep Breathing</p>
            <p className="step-instruction-body">
              Say "Ahhh" with a steady, even breath to inflate the balloon up to the line.
            </p>
          </div>
        </div>

        <div className="step-stage-card">
          {micError && <p className="mic-error">{micError}</p>}
          {stage}
        </div>

        {phase === "idle" && <p className="auto-record-hint">Microphone starts automatically…</p>}
        {running && (
          <p className="auto-record-hint">Keep going — it stops itself when you reach the line.</p>
        )}
        {(success || popped) && (
          <p className="auto-record-hint">
            {success ? "Moving to the next step…" : willRetryPop ? "Starting again…" : "Moving to the next step…"}
          </p>
        )}
      </div>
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

      {stage}

      {phase === "idle" && <p className="auto-record-hint">Microphone starts automatically…</p>}
      {running && (
        <button
          className="stop-btn"
          onClick={() => {
            stop();
            setPhase("idle");
            setSize(0.15);
          }}
        >
          Stop
        </button>
      )}
    </div>
  );
}
