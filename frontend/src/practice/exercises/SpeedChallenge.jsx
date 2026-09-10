import { useEffect, useRef, useState } from "react";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import { useRecorder } from "../../hooks/useRecorder";
import { api } from "../../lib/api";
import { addSessionResult } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import { markPracticeToday } from "../../lib/streaks";
import practiceDecks from "../../data/practiceDecks.json";

const ROUND_LENGTH = 5;
const SECONDS_PER_WORD = 6;
const CORRECT_THRESHOLD = 50; // accuracyPct - matches the tier used elsewhere (lib/sessionFeedback.js)

function pickRound() {
  const allWords = practiceDecks.categories.flatMap((c) => c.words);
  const shuffled = [...allWords].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, ROUND_LENGTH);
}

/**
 * Say each word before the timer runs out. If time expires mid-recording,
 * the recording is stopped and scored on whatever was actually captured
 * (real analysis, not a fabricated pass) - if time expires before the
 * patient even started, that word is honestly logged as missed, not scored
 * as a failed attempt with no audio behind it.
 */
export default function SpeedChallenge({ onBack }) {
  const [round] = useState(pickRound);
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState(SECONDS_PER_WORD);
  const [patientId, setPatientId] = useState(null);
  const [result, setResult] = useState(null); // { correct, accuracyPct } | null
  const [analyzing, setAnalyzing] = useState(false);
  const [missed, setMissed] = useState(false);
  const [scores, setScores] = useState([]); // { correct: bool, missed: bool }
  const recorder = useRecorder();
  const timerRef = useRef(null);

  useEffect(() => {
    getOrCreatePatientId().then(setPatientId);
  }, []);

  const current = round[index];
  const done = index >= round.length;

  // Per-word countdown, independent of recorder state - the whole point of
  // a speed challenge is the pressure to start quickly, not just to finish
  // quickly once already recording.
  useEffect(() => {
    if (done || result || missed) return;
    setSeconds(SECONDS_PER_WORD);
    timerRef.current = setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          clearInterval(timerRef.current);
          if (recorder.status === "recording") {
            recorder.stop();
          } else if (recorder.status === "idle") {
            setMissed(true);
          }
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  useEffect(() => {
    if (recorder.status !== "recorded" || !recorder.blobRef.current || done) return;
    let cancelled = false;
    setAnalyzing(true);
    api
      .analyzeRecording({ patientId, promptText: current, blob: recorder.blobRef.current })
      .then((res) => {
        if (cancelled) return;
        const correct = typeof res.accuracyPct === "number" && res.accuracyPct >= CORRECT_THRESHOLD;
        setResult({ correct, accuracyPct: res.accuracyPct });
        addSessionResult({
          patientId,
          exercise: "Speed Challenge",
          promptText: current,
          targetText: current,
          recognizedText: res.recognizedText,
          accuracyPct: res.accuracyPct,
          durationSec: recorder.elapsed,
          audioBlob: recorder.blobRef.current,
        }).catch(() => {});
      })
      .catch(() => !cancelled && setResult({ correct: false, accuracyPct: null }))
      .finally(() => !cancelled && setAnalyzing(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.status]);

  const next = () => {
    setScores((s) => [...s, { correct: result?.correct === true, missed }]);
    setResult(null);
    setMissed(false);
    recorder.reset();
    const nextIndex = index + 1;
    setIndex(nextIndex);
    if (nextIndex >= round.length) markPracticeToday();
  };

  if (done) {
    const correctCount = scores.filter((s) => s.correct).length;
    const missedCount = scores.filter((s) => s.missed).length;
    return (
      <div className="app-shell" style={{ textAlign: "center" }}>
        <button className="back-btn" onClick={onBack}>
          ← Back to Practice
        </button>
        <h2>Challenge complete</h2>
        <div className="session-summary-stat" style={{ margin: "16px auto", maxWidth: 220 }}>
          <p style={{ fontSize: 26, fontWeight: 600, margin: 0 }}>
            {correctCount}/{round.length}
          </p>
          <p className="exercise-sub" style={{ margin: 0 }}>said correctly in time</p>
        </div>
        {missedCount > 0 && (
          <p className="exercise-sub">{missedCount} word{missedCount > 1 ? "s" : ""} ran out of time</p>
        )}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Speed Challenge</h2>
      <p className="exercise-sub">Word {index + 1} of {round.length}</p>

      <div className="speed-timer-ring">
        <span className={seconds <= 2 ? "speed-timer-value speed-timer-urgent" : "speed-timer-value"}>
          {seconds}
        </span>
      </div>

      <div className="sentence-card">
        <span className="sentence-label">Say this quickly</span>
        <p className="sentence-text">{current}</p>
      </div>

      {missed ? (
        <>
          <p className="session-feedback session-feedback-retry">Out of time - let's try the next one.</p>
          <button className="recorder-btn recorder-btn-primary" onClick={next}>
            {index + 1 < round.length ? "Next word" : "Finish"}
          </button>
        </>
      ) : (
        <>
          <ProfessionalRecorder recorder={recorder} showSpectrogram={false} />
          {analyzing && <p className="exercise-sub" style={{ textAlign: "center" }}>Checking…</p>}
          {result && !analyzing && (
            <div className={`session-feedback${!result.correct ? " session-feedback-retry" : ""}`}>
              {result.correct ? "Got it in time!" : "Close - let's keep going."}
            </div>
          )}
          {recorder.status === "recorded" && !analyzing && (
            <button className="recorder-btn recorder-btn-primary" style={{ marginTop: 8 }} onClick={next}>
              {index + 1 < round.length ? "Next word" : "Finish"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
