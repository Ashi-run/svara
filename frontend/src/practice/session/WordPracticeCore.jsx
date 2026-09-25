import { useEffect, useRef, useState } from "react";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import WordFeedbackCard from "../../components/WordFeedbackCard";
import AsrStatus from "../../components/AsrStatus";
import { api } from "../../lib/api";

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
 *
 * Redesign additions (opt-in, default off - DeckBuilder's plain usage is
 * unaffected):
 *   - autoStart: starts listening on its own shortly after this item
 *     appears - no tap required (Steps 2-4 of the guided session). Resets
 *     per item (keyed off target.text).
 *   - autoStop / autoStopSilenceMs: tap-once-or-auto-started, then
 *     silence detection stops the mic itself (see ProfessionalRecorder).
 *   - autoAdvanceMs: once feedback is showing, automatically calls onDone
 *     after this many ms. The Next/Continue button still works
 *     immediately if the patient doesn't want to wait.
 *   - On an analysis error (backend unreachable, etc.) this retries
 *     automatically ONCE per item before showing the honest error message
 *     and asking the user to repeat manually - "never stuck," but also
 *     never silently pretends a repeated real failure isn't happening.
 *   - zone: which color zone this belongs to (drives the card + feedback
 *     accent color via the `data-zone` CSS hook).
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
  autoStart = false,
  autoStop = false,
  autoStopSilenceMs = 1300,
  autoAdvanceMs = null,
  zone = null,
  fastModel = false,
}) {
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState(null);
  const [autoRetrying, setAutoRetrying] = useState(false);
  const advanceTimerRef = useRef(null);
  const autoStartTimerRef = useRef(null);
  const retryTimerRef = useRef(null);
  const retryCountRef = useRef(0);

  // Reset per-item retry bookkeeping whenever the target changes - each
  // item gets its own single auto-retry allowance, not a global budget.
  useEffect(() => {
    retryCountRef.current = 0;
    setAutoRetrying(false);
  }, [target.text]);

  // Auto-start listening for this item without requiring a tap (Steps
  // 2-4 spec: "auto-start listening"). A short delay lets the new
  // item's text render first so it doesn't feel like the mic beat the UI.
  useEffect(() => {
    if (!autoStart) return;
    if (autoRetrying) return; // the retry-on-error path drives its own restart timer
    if (recorder.status !== "idle") return;
    autoStartTimerRef.current = setTimeout(() => recorder.start(), 500);
    return () => clearTimeout(autoStartTimerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, autoRetrying, target.text, recorder.status]);

  useEffect(() => {
    if (!analyze) return;
    if (recorder.status !== "recorded" || !recorder.blobRef.current) return;
    let cancelled = false;
    setAnalyzing(true);
    setAnalyzeError(null);
    api
      .analyzeRecording({
        patientId,
        promptText: target.text,
        blob: recorder.blobRef.current,
        mode: fastModel ? "fast" : undefined,
      })
      .then((result) => {
        if (cancelled) return;
        setAnalysis(result);
        setAnalyzing(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (retryCountRef.current < 1) {
          // Retry automatically once before asking the user to repeat -
          // this re-records rather than resending the same blob, since a
          // failed request (dropped tunnel connection, timeout) can't
          // usually be resent cheaply once the response has already errored.
          retryCountRef.current += 1;
          setAnalyzing(false);
          setAutoRetrying(true);
          recorder.reset();
          retryTimerRef.current = setTimeout(() => {
            setAutoRetrying(false);
            recorder.start();
          }, 500);
          return;
        }
        setAnalyzing(false);
        setAnalyzeError(err.message || "Couldn't analyze that recording.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.status]);

  // Manual retry after the one automatic retry has already been used up -
  // this is the "friendly error/retry" the person taps themselves, for
  // when the auto-retry also failed (e.g. the tunnel genuinely dropped).
  // Re-recording (not resending the same blob) mirrors the auto-retry path.
  const handleManualRetry = () => {
    setAnalyzeError(null);
    retryCountRef.current = 0;
    recorder.reset();
    setTimeout(() => recorder.start(), 300);
  };

  useEffect(() => () => clearTimeout(retryTimerRef.current), []);

  const handleDone = () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    setAnalysis(null);
    setAnalyzeError(null);
    onDone?.(analyze ? analysis : null);
  };

  // Auto-advance once feedback (or an honest error) is showing - cleared
  // on unmount / on manual Done so it never double-fires.
  useEffect(() => {
    const feedbackReady = recorder.status === "recorded" && !analyzing && (analysis || analyzeError || !analyze);
    if (!autoAdvanceMs || !feedbackReady || !onDone) return;
    advanceTimerRef.current = setTimeout(handleDone, autoAdvanceMs);
    return () => clearTimeout(advanceTimerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.status, analyzing, analysis, analyzeError, autoAdvanceMs]);

  const body = (
    <div data-zone={zone}>
      {onBack && (
        <button className="back-btn" onClick={onBack}>
          ← {backLabel}
        </button>
      )}
      <h2 className="session-header-title" style={{ fontSize: 19, marginBottom: 14 }}>
        {title}
      </h2>

      <div className="step-stage-card">
        <div className="sentence-card zone-card" style={{ boxShadow: "none", margin: 0 }}>
          <span className="sentence-label">{subtitle}</span>
          <p className="sentence-text">{target.text}</p>
        </div>

        <ProfessionalRecorder recorder={recorder} autoStop={autoStop} autoStopSilenceMs={autoStopSilenceMs} />

        {analyze && autoRetrying && (
          <div className="asr-status-row">
            <span className="asr-spinner" role="status" aria-label="Retrying" />
            <p className="exercise-sub">That didn't come through — trying once more…</p>
          </div>
        )}
        <AsrStatus analyzing={analyze && analyzing && !autoRetrying} label="Listening…" />
        {analyze && analysis && !analyzing && <WordFeedbackCard target={target.text} analysis={analysis} />}
        {analyze && analyzeError && !analyzing && !autoRetrying && (
          <AsrStatus error={`${analyzeError} You can still continue, or try again.`} onRetry={handleManualRetry} />
        )}
      </div>

      {recorder.status === "recorded" && recorder.audioURL && onDone && !analyzing && !autoRetrying && (
        <button className="recorder-btn recorder-btn-primary" style={{ marginTop: 8 }} onClick={handleDone}>
          {doneLabel}
        </button>
      )}
    </div>
  );

  return bare ? body : <div className="app-shell">{body}</div>;
}
