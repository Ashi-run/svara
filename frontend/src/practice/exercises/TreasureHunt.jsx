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
import practiceDecks from "../../data/practiceDecks.json";

const PASS_THRESHOLD = 60;
const PIECES = ["🪙", "💎", "⭐", "🪙", "💎"];

// Real words, pulled from School + Difficult CLP Sounds (harder, more
// rewarding targets fit a "treasure" framing better than easy bilabials) -
// same honest-content rule as Animal Voices/Bubble Pop: real linguistic
// content, not filler.
function buildWordPool() {
  const cats = practiceDecks.categories.filter((c) => c.name === "School" || c.name === "Difficult CLP sounds");
  const words = cats.flatMap((c) => c.words);
  return [...new Set(words)].slice(0, PIECES.length);
}

/**
 * "Each correct word reveals treasure pieces. Real speech recognition."
 * Same real analyze-and-score pipeline as Bubble Pop, themed as a
 * treasure-map reveal instead of a bubble pop - one map, five buried
 * pieces, each dug up by a real passing score on a real word.
 */
export default function TreasureHunt({ onBack }) {
  const [words] = useState(buildWordPool);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(() => new Set());
  const [analyzing, setAnalyzing] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [patientId, setPatientId] = useState(null);
  const retriesRef = useRef({});
  const recorder = useRecorder();

  useEffect(() => {
    getOrCreatePatientId().then(setPatientId);
  }, []);

  const target = words[index];
  const done = index >= words.length;

  const analyze = async () => {
    if (!recorder.blobRef.current) return;
    setAnalyzing(true);
    setFeedback(null);
    try {
      const result = await api.analyzeRecording({ patientId, promptText: target, blob: recorder.blobRef.current });
      const pass = typeof result.accuracyPct === "number" && result.accuracyPct >= PASS_THRESHOLD;

      addSessionResult({
        patientId,
        exercise: "Treasure Hunt",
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
        setRevealed((prev) => new Set(prev).add(index));
        setFeedback({ pass: true, message: `You found ${PIECES[index]}!` });
        setTimeout(() => {
          setFeedback(null);
          recorder.reset();
          setIndex((i) => i + 1);
        }, 1500);
      } else {
        const retries = retriesRef.current[index] || 0;
        if (retries < 1) {
          retriesRef.current[index] = retries + 1;
          setFeedback({ pass: false, message: `Heard "${result.recognizedText || "…"}" - dig again!` });
          setTimeout(() => {
            setFeedback(null);
            recorder.reset();
          }, 1600);
        } else {
          setFeedback({ pass: false, message: "This spot's empty - moving to the next one." });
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

  if (words.length === 0) return null; // deck data unavailable - fail quietly, never a blank crash

  if (done) {
    return (
      <div className="app-shell" style={{ textAlign: "center" }}>
        <ConfettiBurst count={24} />
        <h2 className="session-header-title" style={{ marginTop: 12 }}>
          You found {revealed.size} of {words.length} treasures!
        </h2>
        <p className="exercise-sub">Every real word counts toward the map.</p>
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
        Treasure Hunt
      </h2>
      <p className="exercise-sub">Say each word clearly to dig up the next piece of treasure.</p>

      <div className="treasure-map">
        <Illustration name="treasure" zone={null} accentColor="var(--svara-yellow)" accentSoft="var(--svara-yellow-soft)" size={300} className="treasure-map-bg" />
        <div className="treasure-pieces-row">
          {words.map((w, i) => (
            <div key={w + i} className={`treasure-spot${i === index ? " treasure-spot-active" : ""}`}>
              <AnimatePresence mode="wait">
                {revealed.has(i) ? (
                  <motion.span
                    key="piece"
                    initial={{ scale: 0, rotate: -20 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 300, damping: 14 }}
                    className="treasure-piece"
                  >
                    {PIECES[i]}
                  </motion.span>
                ) : (
                  <motion.span key="mound" className="treasure-mound">
                    ⛰️
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>

      <div className="step-stage-card" style={{ textAlign: "center" }}>
        <p className="sentence-text" style={{ margin: "0 0 4px", textTransform: "capitalize" }}>
          Say: "{target}"
        </p>
        {feedback ? (
          <p className={feedback.pass ? "bubble-pop-feedback-pass" : "bubble-pop-feedback-retry"}>{feedback.message}</p>
        ) : analyzing ? (
          <AsrStatus analyzing label="Checking your word…" />
        ) : (
          <ProfessionalRecorder recorder={recorder} autoStop autoStopSilenceMs={5000} />
        )}
      </div>
    </div>
  );
}
