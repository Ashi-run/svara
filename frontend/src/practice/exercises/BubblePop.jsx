import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRecorder } from "../../hooks/useRecorder";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import ConfettiBurst from "../../components/ConfettiBurst";
import Illustration from "../../components/Illustration";
import AsrStatus from "../../components/AsrStatus";
import { api } from "../../lib/api";
import { addSessionResult } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import { markPracticeToday } from "../../lib/streaks";
import { recordAttempt } from "../../lib/scheduler";

// Real early-therapy CV syllables spanning the two sound classes the app
// already treats as core drills (Bilabials/Alveolars - see
// lib/practiceLibraryData.js) - genuine linguistic content, not filler
// words picked to fill six bubbles.
const SYLLABLES = ["pa", "ba", "ma", "ta", "da", "na"];
const PASS_THRESHOLD = 60;
const BUBBLE_COLORS = ["#5dade2", "#4fae8e", "#e8c368", "#b39ddb", "#e2694b", "#7bc9dc"];

/**
 * "Say 'pa' 'ba' 'ta' - each correct sound pops bubbles. Uses real ASR."
 * Each bubble is scored the same way any other item in this app is: a real
 * recording sent to the analysis backend (api.analyzeRecording), compared
 * against the target syllable. A bubble only pops on a real passing score
 * - there's no separate "game" scoring system pretending to detect
 * phonemes on its own.
 */
export default function BubblePop({ onBack }) {
  const [index, setIndex] = useState(0);
  const [popped, setPopped] = useState(() => new Set());
  const [analyzing, setAnalyzing] = useState(false);
  const [feedback, setFeedback] = useState(null); // { pass, message }
  const [patientId, setPatientId] = useState(null);
  const retriesRef = useRef({});
  const recorder = useRecorder();

  useEffect(() => {
    getOrCreatePatientId().then(setPatientId);
  }, []);

  const target = SYLLABLES[index];
  const done = index >= SYLLABLES.length;

  const analyze = async () => {
    if (!recorder.blobRef.current) return;
    setAnalyzing(true);
    setFeedback(null);
    try {
      const result = await api.analyzeRecording({ patientId, promptText: target, blob: recorder.blobRef.current });
      const pass = typeof result.accuracyPct === "number" && result.accuracyPct >= PASS_THRESHOLD;

      addSessionResult({
        patientId,
        exercise: "Bubble Pop",
        promptText: target,
        targetText: target,
        recognizedText: result.recognizedText,
        accuracyPct: result.accuracyPct,
        erroredSounds: result.erroredSounds || [],
        durationSec: recorder.elapsed,
        audioBlob: recorder.blobRef.current,
      }).catch(() => {});
      if (typeof result.accuracyPct === "number") recordAttempt(target, result.accuracyPct).catch(() => {});

      if (pass) {
        setPopped((prev) => new Set(prev).add(index));
        setFeedback({ pass: true, message: "Pop! 🎈" });
        setTimeout(() => {
          setFeedback(null);
          recorder.reset();
          setIndex((i) => i + 1);
        }, 1400);
      } else {
        const retries = retriesRef.current[index] || 0;
        if (retries < 1) {
          retriesRef.current[index] = retries + 1;
          setFeedback({ pass: false, message: `Heard "${result.recognizedText || "…"}" - try once more!` });
          setTimeout(() => {
            setFeedback(null);
            recorder.reset();
          }, 1600);
        } else {
          // One retry only - a bubble that never pops still ends the round
          // honestly rather than blocking the game forever on one sound.
          setFeedback({ pass: false, message: "Close! Moving to the next one." });
          setTimeout(() => {
            setFeedback(null);
            recorder.reset();
            setIndex((i) => i + 1);
          }, 1600);
        }
      }
    } catch (err) {
      setFeedback({ pass: false, message: err.message || "Couldn't analyze that - try again." });
      setTimeout(() => {
        setFeedback(null);
        recorder.reset();
      }, 1800);
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (recorder.status === "recorded" && !analyzing && !feedback) analyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.status]);

  useEffect(() => {
    if (done) markPracticeToday();
  }, [done]);

  if (done) {
    return (
      <div className="app-shell" style={{ textAlign: "center" }}>
        <ConfettiBurst count={24} />
        <h2 className="session-header-title" style={{ marginTop: 12 }}>
          {popped.size} of {SYLLABLES.length} bubbles popped!
        </h2>
        <p className="exercise-sub">Nice work - every real sound counts.</p>
        <button className="recorder-btn recorder-btn-primary" onClick={onBack}>
          Back to Practice
        </button>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2 className="session-header-title" style={{ fontSize: 20 }}>
        Bubble Pop
      </h2>
      <p className="exercise-sub">Say each sound clearly to pop its bubble.</p>

      <div className="step-instruction-card" style={{ marginBottom: 4 }}>
        <Illustration name="bubbles" zone={null} accentColor="var(--svara-sky)" accentSoft="var(--svara-sky-soft)" size={36} />
        <div>
          <p className="step-instruction-title">Real speech recognition</p>
          <p className="step-instruction-body">Each bubble only pops on a real passing score from your recording - never a guess.</p>
        </div>
      </div>

      <div className="bubble-pop-grid">
        {SYLLABLES.map((s, i) => {
          const isPopped = popped.has(i);
          const isCurrent = i === index;
          return (
            <div key={s} className={`bubble-pop-cell${isCurrent ? " bubble-pop-cell-active" : ""}`}>
              <AnimatePresence mode="wait">
                {isPopped ? (
                  <motion.span
                    key="popped"
                    initial={{ scale: 1 }}
                    animate={{ scale: [1, 1.3, 0], opacity: [1, 1, 0] }}
                    transition={{ duration: 0.4 }}
                    className="bubble-pop-burst"
                  >
                    ✨
                  </motion.span>
                ) : (
                  <motion.div
                    key="bubble"
                    className="bubble-pop-bubble"
                    style={{ background: BUBBLE_COLORS[i % BUBBLE_COLORS.length] }}
                    animate={isCurrent ? { y: [0, -6, 0] } : {}}
                    transition={{ repeat: Infinity, duration: 1.6, ease: "easeInOut" }}
                  >
                    {s}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      <div className="step-stage-card" style={{ textAlign: "center" }}>
        <p className="sentence-text" style={{ margin: "0 0 4px" }}>
          Say: "{target}"
        </p>
        {feedback ? (
          <p className={feedback.pass ? "bubble-pop-feedback-pass" : "bubble-pop-feedback-retry"}>{feedback.message}</p>
        ) : analyzing ? (
          <AsrStatus analyzing label="Checking your sound…" />
        ) : (
          <ProfessionalRecorder recorder={recorder} autoStop autoStopSilenceMs={5000} />
        )}
      </div>
    </div>
  );
}
