import { useEffect, useState } from "react";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import Illustration from "../../components/Illustration";
import AsrStatus from "../../components/AsrStatus";
import { useRecorder } from "../../hooks/useRecorder";
import { api } from "../../lib/api";
import { closerMatch } from "../../lib/textDistance";
import { addSessionResult } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import { markPracticeToday } from "../../lib/streaks";
import minimalPairs from "../../data/minimalPairs.json";

const ROUND_LENGTH = 6;

// This screen had no illustration of any kind before - just a plain
// "Contrast: p / b (voicing)" caption. Each of the three contrast
// *families* in minimalPairs.json (voicing / place / nasal-oral) gets its
// own distinct icon (see components/Illustration.jsx) rather than every
// pair looking identical.
function contrastIllustration(contrast) {
  if (/nasal/i.test(contrast)) return "nasaloral";
  if (/place/i.test(contrast)) return "place";
  return "voicing";
}

function pickRound() {
  const shuffled = [...minimalPairs].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(ROUND_LENGTH, shuffled.length)).map((pair) => ({
    ...pair,
    target: Math.random() < 0.5 ? pair.a : pair.b,
  }));
}

/**
 * Minimal Pair Trainer - practices the sound distinctions CLP speech most
 * often blurs (voicing pairs like p/b, t/d, k/g; nasal/oral pairs like
 * m/b). Scoring is real: the patient's actual transcribed speech is
 * compared against BOTH candidate words (lib/textDistance.js), and correct
 * means the transcription is genuinely closer to the target than to its
 * minimal-pair distractor - not a fabricated pass/fail.
 */
export default function MinimalPairTrainer({ onBack }) {
  const [round, setRound] = useState(pickRound);
  const [index, setIndex] = useState(0);
  const [patientId, setPatientId] = useState(null);
  const [result, setResult] = useState(null); // { correct, detected } | null
  const [analyzing, setAnalyzing] = useState(false);
  // Distinct from "ASR couldn't confidently tell" (result.correct === null,
  // a real content-level outcome) - this is a genuine network/backend
  // failure, which needs its own message + retry rather than being folded
  // into "couldn't tell that time."
  const [netError, setNetError] = useState(null);
  const [scores, setScores] = useState([]); // booleans, one per completed trial
  const recorder = useRecorder();

  useEffect(() => {
    getOrCreatePatientId().then(setPatientId);
  }, []);

  const current = round[index];
  const done = index >= round.length;

  useEffect(() => {
    if (recorder.status !== "recorded" || !recorder.blobRef.current || done) return;
    let cancelled = false;
    setAnalyzing(true);
    setNetError(null);
    api
      .analyzeRecording({ patientId, promptText: current.target, blob: recorder.blobRef.current })
      .then((res) => {
        if (cancelled) return;
        const detected = closerMatch(res.recognizedText, current.a, current.b);
        const correct = detected === current.target;
        setResult({ correct, detected, recognizedText: res.recognizedText });

        // Binary correct/incorrect IS the real, honest accuracy measure for
        // this specific game (did the transcription land on the target
        // word or its minimal-pair distractor) - not a fabricated score,
        // just coarser than the char-level diff other exercises use.
        addSessionResult({
          patientId,
          exercise: "Minimal Pair Trainer",
          promptText: current.target,
          targetText: current.target,
          recognizedText: res.recognizedText,
          accuracyPct: correct ? 100 : 0,
          durationSec: recorder.elapsed,
          audioBlob: recorder.blobRef.current,
        }).catch(() => {});
      })
      .catch((err) => !cancelled && setNetError(err.message || "Couldn't reach the backend."))
      .finally(() => !cancelled && setAnalyzing(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.status]);

  const retryAfterNetError = () => {
    setNetError(null);
    recorder.reset();
  };

  const next = () => {
    if (result) setScores((s) => [...s, result.correct === true]);
    setResult(null);
    recorder.reset();
    setIndex((i) => i + 1);
    if (index + 1 >= round.length) markPracticeToday();
  };

  const playAgain = () => {
    setRound(pickRound());
    setIndex(0);
    setScores([]);
    setResult(null);
    recorder.reset();
  };

  if (done) {
    const correctCount = scores.filter(Boolean).length;
    return (
      <div className="app-shell" style={{ textAlign: "center" }}>
        <button className="back-btn" onClick={onBack}>
          ← Back to Practice
        </button>
        <h2>Round complete</h2>
        <div className="session-summary-stat" style={{ margin: "16px auto", maxWidth: 220 }}>
          <p style={{ fontSize: 26, fontWeight: 600, margin: 0 }}>
            {correctCount}/{scores.length}
          </p>
          <p className="exercise-sub" style={{ margin: 0 }}>words correctly distinguished</p>
        </div>
        <button className="recorder-btn recorder-btn-primary" onClick={playAgain}>
          Play another round
        </button>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Minimal Pair Trainer</h2>
      <p className="exercise-sub">
        {index + 1} of {round.length} · Contrast: {current.contrast}
      </p>

      <div className="step-instruction-card">
        <span className="step-instruction-icon">
          <Illustration name={contrastIllustration(current.contrast)} zone="sounds" size={36} />
        </span>
        <div>
          <p className="step-instruction-title">{current.contrast}</p>
          <p className="step-instruction-body">
            Listen for the difference, then say the highlighted word clearly.
          </p>
        </div>
      </div>

      <div className="minimal-pair-row">
        <div className={`minimal-pair-word${current.target === current.a ? " minimal-pair-word-target" : ""}`}>
          {current.a}
        </div>
        <div className={`minimal-pair-word${current.target === current.b ? " minimal-pair-word-target" : ""}`}>
          {current.b}
        </div>
      </div>
      <p className="exercise-sub" style={{ textAlign: "center" }}>
        Say the highlighted word
      </p>

      <ProfessionalRecorder recorder={recorder} showSpectrogram={false} />

      <AsrStatus analyzing={analyzing} label="Listening…" />
      {netError && !analyzing && <AsrStatus error={netError} onRetry={retryAfterNetError} />}
      {result && !analyzing && (
        <div className={`session-feedback${result.correct === false ? " session-feedback-retry" : ""}`}>
          {result.correct === true && `Nice - that was clearly "${current.target}."`}
          {result.correct === false &&
            `That sounded more like "${result.detected}." Try again, focusing on the ${current.contrast} sound.`}
        </div>
      )}

      {recorder.status === "recorded" && !analyzing && !netError && (
        <button className="recorder-btn recorder-btn-primary" style={{ marginTop: 8 }} onClick={next}>
          {index + 1 < round.length ? "Next" : "Finish round"}
        </button>
      )}
    </div>
  );
}
