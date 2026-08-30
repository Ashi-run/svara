import { useState } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import { analyzeRecording, wordLevelBreakdown } from "../../lib/speechMock";
import { markPracticeToday } from "../../lib/streaks";
import sentences from "../../mock/sentences.json";

export default function PhonemeReview({ onBack }) {
  const [index, setIndex] = useState(0);
  const [analysis, setAnalysis] = useState(null);
  const recorder = useRecorder();
  const target = sentences[index].text;

  const handleStop = () => {
    recorder.stop();
  };

  const runAnalysis = () => {
    setAnalysis(analyzeRecording(target, String(Date.now())));
    markPracticeToday();
  };

  const nextSentence = () => {
    recorder.reset();
    setAnalysis(null);
    setIndex((i) => (i + 1) % sentences.length);
  };

  const words = analysis ? wordLevelBreakdown(target, "words") : [];

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Phoneme Error Breakdown</h2>
      <p className="exercise-sub">Say the sentence, then see which sounds need work.</p>

      <div className="sentence-card">
        <span className="sentence-label">Say this out loud</span>
        <p className="sentence-text">{target}</p>
      </div>

      {recorder.micError && <p className="mic-error">{recorder.micError}</p>}

      {recorder.status === "idle" && <button onClick={recorder.start}>● Start recording</button>}
      {recorder.status === "recording" && (
        <button className="stop-btn" onClick={handleStop}>
          Stop
        </button>
      )}
      {recorder.status === "recorded" && !analysis && (
        <button onClick={runAnalysis}>Analyze recording</button>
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
                <span key={i} className={`word-chip word-${w.tier}`}>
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
