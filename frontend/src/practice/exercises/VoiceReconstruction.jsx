import { useState, useRef } from "react";
import { CheckCircle2 } from "lucide-react";
import { useRecorder } from "../../hooks/useRecorder";
import { markPracticeToday } from "../../lib/streaks";
import { wordLevelDiff } from "../../lib/wordDiff";
import { useBackendHealth } from "../../hooks/useBackendHealth";
import { addSessionResult } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import { getScoreStatus } from "../../lib/scoreLanguage";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

/**
 * POSTs via XMLHttpRequest for real upload-progress events (xhr.upload.
 * onprogress) - fetch has no equivalent for a single request/response call.
 */
function postWithProgress(url, formData, onUploadProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onUploadProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(xhr.response);
      } else {
        reject(new Error(`Backend returned ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error reaching backend"));
    xhr.send(formData);
  });
}

export default function VoiceReconstruction({ onBack }) {
  const recorder = useRecorder();
  const mediaStreamRef = useRef(null);
  const { status: backendStatus, detail: backendDetail } = useBackendHealth();

  const [targetText, setTargetText] = useState("");

  // idle | uploading | whisper-processing | done | error
  const [phase, setPhase] = useState("idle");
  const [uploadPct, setUploadPct] = useState(0);
  const [recognizedText, setRecognizedText] = useState("");
  const [errorMsg, setErrorMsg] = useState(null);
  const [accuracyPct, setAccuracyPct] = useState(null); // null = no target set, never fabricated
  const [taggedWords, setTaggedWords] = useState(null);
  const [processingSeconds, setProcessingSeconds] = useState(null); // real, measured server-side per request

  const backendReady = backendStatus === "healthy";

  const handleTranscribe = async () => {
    if (!recorder.blobRef.current) return;
    setPhase("uploading");
    setUploadPct(0);
    setErrorMsg(null);

    const patientId = await getOrCreatePatientId();
    const form = new FormData();
    form.append("patientId", patientId);
    if (targetText.trim()) form.append("promptText", targetText.trim());
    form.append("audio", recorder.blobRef.current, "recording.webm");

    try {
      const result = await postWithProgress(`${API_URL}/api/transcribe`, form, (pct) => {
        setUploadPct(pct);
        if (pct >= 1) setPhase("whisper-processing");
      });

      const decodedText = result.recognizedText || "";
      let realAccuracy = typeof result.accuracyPct === "number" ? result.accuracyPct : null;
      let diff = null;
      if (targetText.trim() && realAccuracy !== null) {
        diff = wordLevelDiff(targetText.trim(), decodedText).taggedWords;
      }

      setRecognizedText(decodedText);
      setAccuracyPct(realAccuracy);
      setTaggedWords(diff);
      setProcessingSeconds(typeof result.processingSeconds === "number" ? result.processingSeconds : null);
      setPhase("done");
      markPracticeToday();

      addSessionResult({
        patientId,
        exercise: "Voice Reconstruction",
        promptText: targetText.trim() || null,
        targetText: targetText.trim() || null,
        recognizedText: decodedText,
        accuracyPct: realAccuracy,
        erroredSounds: [],
        durationSec: recorder.elapsed,
        audioBlob: recorder.blobRef.current || null,
      }).catch(() => {});
    } catch (err) {
      console.error("Transcription failed:", err);
      setErrorMsg(
        `Couldn't reach the backend at ${API_URL}. ${err.message || ""}`.trim()
      );
      setPhase("error");
    }
  };

  const reset = () => {
    recorder.reset();
    setPhase("idle");
    setUploadPct(0);
    setRecognizedText("");
    setErrorMsg(null);
    setAccuracyPct(null);
    setTaggedWords(null);
    setProcessingSeconds(null);
  };

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Recording Analysis</h2>
      <p className="exercise-sub">
        Record a sentence in your own voice and see how the app heard it, using your
        cleft-adapted speech model.
      </p>
      <div className="stub-banner">
        This screen shows real speech recognition only — it does not generate or fake
        corrected audio. Voice reconstruction (hearing a clearer version in your own voice)
        isn't built yet, so it isn't shown here as if it were.
      </div>

      {phase === "idle" && recorder.status === "idle" && (
        <div className="target-text-block">
          <label className="sentence-label" htmlFor="target-text-input">
            What are you trying to say? (optional — enables a real accuracy score)
          </label>
          <input
            id="target-text-input"
            className="deck-input"
            value={targetText}
            onChange={(e) => setTargetText(e.target.value)}
            placeholder="e.g. The sun is shining today"
          />
        </div>
      )}

      {phase === "idle" && (
        <ProfessionalRecorder recorder={recorder} mediaStreamRef={mediaStreamRef} showSpectrogram />
      )}

      {errorMsg && <p className="mic-error">{errorMsg}</p>}

      {recorder.status === "recorded" && phase === "idle" && (
        <>
          <button onClick={handleTranscribe} disabled={!backendReady}>
            Transcribe
          </button>
          {!backendReady && (
            <p className="exercise-sub" style={{ marginTop: 6 }}>
              {backendStatus === "checking"
                ? "Checking connection…"
                : backendStatus === "adapter-missing"
                ? "The analysis service isn't ready yet — try again in a moment."
                : "Can't reach the analysis service right now — check your connection and try again."}
            </p>
          )}
        </>
      )}

      {phase === "uploading" && (
        <div className="processing-indicator-v2">
          <div className="analysis-spinner-frame">
            <div className="analysis-spin-ring" />
          </div>
          <h3 className="display-heading" style={{ fontSize: 19, textAlign: "center" }}>Analyzing Your Session</h3>
          <p className="exercise-sub" style={{ textAlign: "center", margin: "0 0 14px" }}>
            Uploading your recording to the on-device model.
          </p>
          <p className="eyebrow-label" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Uploading audio</span><span>{Math.round(uploadPct * 100)}%</span>
          </p>
          <div className="processing-bar-track">
            <div
              className="processing-bar-fill processing-bar-fill-determinate"
              style={{ width: `${Math.round(uploadPct * 100)}%` }}
            />
          </div>
        </div>
      )}
      {phase === "whisper-processing" && (
        <div className="processing-indicator-v2">
          <div className="analysis-spinner-frame">
            <div className="analysis-spin-ring" />
          </div>
          <h3 className="display-heading" style={{ fontSize: 19, textAlign: "center" }}>Analyzing Your Session</h3>
          <p className="exercise-sub" style={{ textAlign: "center", margin: "0 0 14px" }}>
            Checking your recording against the target - this doesn't have a fixed
            duration, so there's no fake percentage here, just a moment's wait.
          </p>
          <div className="processing-bar-track">
            <div className="processing-bar-fill" />
          </div>
        </div>
      )}

      {phase === "done" && (
        <div className="analysis-block">
          <div className="analysis-card">
            <span className="sentence-label">How the app heard you</span>
            {taggedWords ? (
              <p className="tagged-words-display">
                {taggedWords.map((w, i) => (
                  <span key={i} className={`tagged-word tagged-word-${w.status}`}>
                    {w.word}
                  </span>
                ))}
              </p>
            ) : (
              <p className="mono-text">{recognizedText}</p>
            )}
          </div>

          {(() => {
            const status = getScoreStatus({
              accuracyPct,
              recognizedText,
              durationSec: recorder.elapsed,
            });
            return (
              <div className="analysis-card">
                <span className="sentence-label">Result</span>
                <p className={`score-status score-status-${status.tone}`}>{status.label}</p>
                {accuracyPct !== null && (
                  <p className="exercise-sub" style={{ margin: "4px 0 0" }}>
                    Practice score: {accuracyPct}% match to your target — a rough guide, not a
                    clinical measurement.
                  </p>
                )}
                {accuracyPct === null && (
                  <p className="exercise-sub" style={{ margin: "4px 0 0" }}>
                    No target text was set, so there's nothing to compare it against — the
                    transcription above is still real.
                  </p>
                )}
              </div>
            );
          })()}

          <div className="analysis-card">
            <span className="sentence-label">Your recording</span>
            <p className="exercise-sub" style={{ margin: "4px 0 8px" }}>
              This is your unmodified recording, not corrected audio.
            </p>
            <audio src={recorder.audioURL} controls style={{ width: "100%" }} />
          </div>

          {/* Collapsed by default - patients shouldn't need to see model
              internals to understand their own practice result. Real data
              only ("unavailable" rather than a guess), just not the
              headline of the screen anymore. */}
          <details className="analysis-card">
            <summary className="sentence-label" style={{ cursor: "pointer" }}>
              Technical details
            </summary>
            <div className="model-card-row">
              <span className="model-card-key">Model</span>
              <span className="model-card-value">
                {backendDetail?.model_name
                  ? `${backendDetail.model_name}${backendDetail.adapter_type ? ` + ${backendDetail.adapter_type}` : ""}`
                  : "unavailable"}
              </span>
            </div>
            <div className="model-card-row">
              <span className="model-card-key">Language</span>
              <span className="model-card-value">
                {backendDetail?.language === "en" ? "English" : backendDetail?.language || "unavailable"}
              </span>
            </div>
            <div className="model-card-row">
              <span className="model-card-key">Processing</span>
              <span className="model-card-value">
                {typeof processingSeconds === "number" ? `${processingSeconds}s` : "unavailable"}
              </span>
            </div>
            <div className="model-card-row">
              <span className="model-card-key">Adapter</span>
              <span className="model-card-value">
                {backendDetail?.adapter ? (
                  <>
                    Loaded <CheckCircle2 className="w-3.5 h-3.5 inline" style={{ color: "#3e6b64" }} />
                  </>
                ) : (
                  "Not loaded"
                )}
              </span>
            </div>
          </details>

          <button onClick={reset}>Try another recording</button>
        </div>
      )}
    </div>
  );
}
