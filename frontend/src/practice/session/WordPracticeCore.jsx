import { useEffect, useState } from "react";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import { api } from "../../lib/api";
import { getEncouragement } from "../../lib/sessionFeedback";

/**
 * The actual "record this word, hear it back" screen - extracted out of
 * DeckBuilder.jsx (Batch 1), now also used by the Daily Session's
 * SoundTargetStep/WordStep/SentenceStep (Batch 2).
 *
 * `analyze` is opt-in and OFF by default, so DeckBuilder's exact original
 * behavior (record, play back, done - no backend call) is unchanged. When a
 * caller passes `analyze` + `patientId`, this calls the same real
 * api.analyzeRecording() the Patient View flow already uses - no mock
 * fallback, no fabricated score. A failed/offline analysis shows an honest
 * message and still lets the patient continue (a flaky backend shouldn't
 * block a session in progress).
 *
 * Deliberately does NOT call markPracticeToday() or save to session
 * history itself - the caller decides that (see WordStep/SentenceStep/
 * SoundTargetStep, which call addSessionResult with the real analysis
 * result before advancing).
 */
export default function WordPracticeCore({
  target,
  title = "Word Practice",
  subtitle = "Say this out loud",
  backLabel = "Back",
  onBack,
  onDone,
  doneLabel = "Done",
  recorder,
  analyze = false,
  patientId = null,
  bare = false,
}) {
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState(null);

  useEffect(() => {
    if (!analyze) return;
    if (recorder.status !== "recorded" || !recorder.blobRef.current) return;
    let cancelled = false;
    setAnalyzing(true);
    setAnalyzeError(null);
    api
      .analyzeRecording({ patientId, promptText: target.text, blob: recorder.blobRef.current })
      .then((result) => !cancelled && setAnalysis(result))
      .catch((err) => !cancelled && setAnalyzeError(err.message || "Couldn't analyze that recording."))
      .finally(() => !cancelled && setAnalyzing(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.status]);

  const handleDone = () => {
    setAnalysis(null);
    setAnalyzeError(null);
    onDone?.(analyze ? analysis : null);
  };

  const body = (
    <>
      {onBack && (
        <button className="back-btn" onClick={onBack}>
          ← {backLabel}
        </button>
      )}
      <h2>{title}</h2>

      <div className="sentence-card">
        <span className="sentence-label">{subtitle}</span>
        <p className="sentence-text">{target.text}</p>
      </div>

      <ProfessionalRecorder recorder={recorder} />

      {analyze && analyzing && (
        <p className="exercise-sub" style={{ textAlign: "center" }}>
          Listening…
        </p>
      )}
      {analyze && analysis && !analyzing && (
        <div className="session-feedback">{getEncouragement(analysis.accuracyPct)}</div>
      )}
      {analyze && analyzeError && !analyzing && (
        <p className="exercise-sub" style={{ textAlign: "center" }}>
          {analyzeError} You can still continue.
        </p>
      )}

      {recorder.status === "recorded" && recorder.audioURL && onDone && !analyzing && (
        <button className="recorder-btn recorder-btn-primary" style={{ marginTop: 8 }} onClick={handleDone}>
          {doneLabel}
        </button>
      )}
    </>
  );

  return bare ? body : <div className="app-shell">{body}</div>;
}
