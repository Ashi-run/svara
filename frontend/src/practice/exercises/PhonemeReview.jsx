import { useState, useRef } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import { api } from "../../lib/api";
import { wordLevelDiff } from "../../lib/wordDiff";
import { markPracticeToday } from "../../lib/streaks";
import { getOrCreatePatientId } from "../../lib/patientId";
import { addSessionResult } from "../../lib/db";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import Illustration from "../../components/Illustration";
import AsrStatus from "../../components/AsrStatus";
import sentences from "../../mock/sentences.json";

export default function PhonemeReview({ onBack }) {
  const [index, setIndex] = useState(0);
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState(null);
  const recorder = useRecorder();
  const mediaStreamRef = useRef(null);
  const target = sentences[index].text;

  const runAnalysis = async () => {
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const patientId = await getOrCreatePatientId();
      const result = await api.analyzeRecording({
        patientId,
        promptText: target,
        blob: recorder.blobRef.current,
      });
      setAnalysis(result);
      markPracticeToday();
      // PhonemeReview previously never persisted results, so this exercise's
      // attempts never showed up in Progress or the word-comparison feature -
      // it silently vanished after each session. Now it saves like every
      // other exercise.
      addSessionResult({
        patientId,
        exercise: "Phoneme Error Breakdown",
        promptText: target,
        targetText: target,
        recognizedText: result.recognizedText,
        accuracyPct: result.accuracyPct,
        erroredSounds: result.erroredSounds || [],
        durationSec: recorder.elapsed,
        audioBlob: recorder.blobRef.current || null,
      }).catch(() => {});
    } catch (err) {
      console.error("Phoneme review analysis failed:", err);
      setAnalyzeError(
        err.message?.includes("queued")
          ? "Backend unreachable — this attempt was queued for sync once you're back online."
          : "Couldn't reach the backend. Check the connection status in the top bar and try again."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const nextSentence = () => {
    recorder.reset();
    setAnalysis(null);
    setAnalyzeError(null);
    setIndex((i) => (i + 1) % sentences.length);
  };

  const words = analysis ? wordLevelDiff(target, analysis.recognizedText).taggedWords : [];

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 2 }}>
        <Illustration name="detective" zone={null} accentColor="var(--svara-lavender)" accentSoft="var(--svara-lavender-soft)" size={36} />
        <h2 style={{ margin: 0 }}>Phoneme Error Breakdown</h2>
      </div>
      <p className="exercise-sub">Say the sentence, then see which sounds need work.</p>

      <div className="sentence-card">
        <span className="sentence-label">Say this out loud</span>
        <p className="sentence-text">{target}</p>
      </div>

      {analyzeError && <AsrStatus error={analyzeError} onRetry={runAnalysis} />}

      {!analysis && recorder.status !== "recorded" && (
        <ProfessionalRecorder recorder={recorder} mediaStreamRef={mediaStreamRef} />
      )}
      {recorder.status === "recorded" && !analysis && !analyzeError && (
        <>
          <AsrStatus analyzing={analyzing} label="Analyzing your recording…" />
          {!analyzing && <button onClick={runAnalysis}>Analyze recording</button>}
        </>
      )}

      {analysis && (
        <div className="analysis-block">
          <div className="analysis-card">
            <span className="sentence-label">What we heard</span>
            <p className="mono-text">{analysis.recognizedText}</p>
          </div>

          <div className="analysis-card">
            <span className="sentence-label">Target — highlighted sounds need practice</span>
            <p className="highlighted-text">
              {analysis.chars.map((c, i) => (
                <span
                  key={i}
                  className={
                    c.status === "error"
                      ? "phoneme-error"
                      : c.status === "match"
                      ? "phoneme-match"
                      : ""
                  }
                  title={c.status === "error" ? `Compensatory error on /${c.char}/` : undefined}
                >
                  {c.char}
                </span>
              ))}
            </p>
          </div>

          <div className="accuracy-row">
            <div className="accuracy-score">{analysis.accuracyPct}%</div>
            <div className="chip-row">
              {analysis.erroredSounds.map((s) => (
                <span key={s} className="chip">
                  /{s}/
                </span>
              ))}
            </div>
          </div>

          <div className="word-breakdown">
            <span className="sentence-label">Word-level breakdown</span>
            <div className="word-row">
              {words.map((w, i) => (
                <span key={i} className={`word-chip word-${w.status === "match" ? "clear" : "error"}`}>
                  {w.word}
                </span>
              ))}
            </div>
          </div>

          <button onClick={nextSentence}>Next sentence</button>
        </div>
      )}
    </div>
  );
}
