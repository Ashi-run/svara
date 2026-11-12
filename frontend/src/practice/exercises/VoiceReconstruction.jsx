import { useState, useRef } from "react";
import { CheckCircle2, Gauge, Timer, Sparkles, ArrowRight } from "lucide-react";
import { useRecorder } from "../../hooks/useRecorder";
import { markPracticeToday } from "../../lib/streaks";
import { wordLevelDiff } from "../../lib/wordDiff";
import { useBackendHealth } from "../../hooks/useBackendHealth";
import { addSessionResult } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import { getScoreStatus } from "../../lib/scoreLanguage";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import TranscriptViewer from "../../components/TranscriptViewer";
import VoiceCloneReplay from "../VoiceCloneReplay";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

/**
 * POSTs via XMLHttpRequest for real upload-progress events (xhr.upload.
 * onprogress) - fetch has no equivalent for a single request/response call.
 * Has its own real timeout for the same reason lib/api.js's
 * fetchWithTimeout exists: a hung request here used to leave the screen on
 * "Analyzing…" forever with no way out, which is the same failure class as
 * the guided-session auto-advance getting stuck on a request that never
 * resolves either way.
 */
function postWithProgress(url, formData, onUploadProgress, timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.responseType = "json";
    xhr.timeout = timeoutMs;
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
    xhr.ontimeout = () => reject(new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s - the backend may be slow or unreachable.`));
    xhr.send(formData);
  });
}

// Real, rule-based suggestion from the sound classes that actually came
// back errored in this recording - not a fabricated "AI recommendation".
// Bilabial/alveolar letters route to the matching Practice Library
// category (see lib/practiceLibraryData.js); anything else with a low
// score points at Speech Mirror's visual placement feedback, which this
// screen's audio-only view can't provide.
function suggestNextExercise(erroredSounds, accuracyPct) {
  const set = new Set((erroredSounds || []).map((s) => s.toLowerCase()));
  if (["p", "b", "m"].some((s) => set.has(s))) {
    return { label: "Practice Bilabials", sub: "p, b, and m came up as the sounds to work on", path: "/practice/practice-library" };
  }
  if (["t", "d", "n", "l"].some((s) => set.has(s))) {
    return { label: "Practice Alveolars", sub: "t, d, n, and l came up as the sounds to work on", path: "/practice/practice-library" };
  }
  if (typeof accuracyPct === "number" && accuracyPct < 70) {
    return { label: "Try Speech Mirror", sub: "Visual lip/jaw feedback can help with sounds that don't come through in audio alone", path: "/practice/speech-mirror" };
  }
  if (typeof accuracyPct === "number") {
    return { label: "Keep going in Practice Library", sub: "Solid recording - build on it with a full category", path: "/practice/practice-library" };
  }
  return null;
}

export default function VoiceReconstruction({ onBack, navigate }) {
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
  const [confidencePct, setConfidencePct] = useState(null); // real model confidence, or null if unavailable
  const [erroredSounds, setErroredSounds] = useState([]);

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
      setConfidencePct(typeof result.confidencePct === "number" ? result.confidencePct : null);
      setErroredSounds(result.erroredSounds || []);
      setPhase("done");
      markPracticeToday();

      addSessionResult({
        patientId,
        exercise: "Recording Analysis",
        promptText: targetText.trim() || null,
        targetText: targetText.trim() || null,
        recognizedText: decodedText,
        accuracyPct: realAccuracy,
        confidencePct: typeof result.confidencePct === "number" ? result.confidencePct : null,
        erroredSounds: result.erroredSounds || [],
        durationSec: recorder.elapsed,
        audioBlob: recorder.blobRef.current || null,
      }).catch(() => {});
    } catch (err) {
      console.error("Transcription failed:", err);
      setErrorMsg(`Couldn't reach the backend at ${API_URL}. ${err.message || ""}`.trim());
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
    setConfidencePct(null);
    setErroredSounds([]);
  };

  // Real, derived from the actual recording length + real transcript word
  // count - not a modeled/estimated rate.
  const wordsPerMinute =
    recognizedText && recorder.elapsed > 0
      ? Math.round((recognizedText.trim().split(/\s+/).filter(Boolean).length / recorder.elapsed) * 60)
      : null;

  const suggestion = phase === "done" ? suggestNextExercise(erroredSounds, accuracyPct) : null;

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2 className="session-header-title" style={{ fontSize: 20 }}>
        Recording Analysis
      </h2>
      <p className="exercise-sub">
        Record a sentence in your own voice and see how the app heard it, using your
        cleft-adapted speech model.
      </p>
      <div className="stub-banner">
        Transcription and voice reconstruction are processed by the backend. Voice replay
        requires a saved reference recording of at least 3 seconds.
      </div>

      {phase === "idle" && (
        <div className="step-stage-card">
          {recorder.status === "idle" && (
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

          <ProfessionalRecorder recorder={recorder} mediaStreamRef={mediaStreamRef} showSpectrogram />

          {errorMsg && <p className="mic-error">{errorMsg}</p>}

          {recorder.status === "recorded" && (
            <>
              <button className="recorder-btn recorder-btn-primary" onClick={handleTranscribe} disabled={!backendReady}>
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
        </div>
      )}

      {(phase === "uploading" || phase === "whisper-processing") && (
        <div className="step-stage-card analysis-hero-card">
          <div className="analysis-hero-art">
            <span className="analysis-hero-ring" />
          </div>
          <h3 className="analysis-title">Analyzing Your Recording</h3>
          <p className="analysis-sub">
            Your cleft-adapted speech model is processing the audio to show you a real transcript.
          </p>
          <div className="analysis-progress-row">
            <span>{phase === "uploading" ? "Uploading audio" : "Transcribing"}</span>
            {phase === "uploading" && <span>{Math.round(uploadPct * 100)}%</span>}
          </div>
          <div className="processing-bar-track">
            <div
              className={phase === "uploading" ? "processing-bar-fill processing-bar-fill-determinate" : "processing-bar-fill"}
              style={phase === "uploading" ? { width: `${Math.round(uploadPct * 100)}%` } : undefined}
            />
          </div>
        </div>
      )}

      {phase === "done" && (
        <div className="analysis-block">
          <div className="step-stage-card">
            <span className="sentence-label">How the app heard you</span>
            <TranscriptViewer text={recognizedText} taggedWords={taggedWords} />
          </div>

          {(() => {
            const status = getScoreStatus({ accuracyPct, recognizedText, durationSec: recorder.elapsed });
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

          <div className="session-complete-stat-row">
            <div className="session-complete-stat">
              <span className="session-complete-stat-icon" style={{ background: "var(--svara-sky-soft)", color: "#2e7ab5" }}>
                <Timer className="w-4 h-4" />
              </span>
              <p className="session-complete-stat-label">Speaking speed</p>
              <p className="session-complete-stat-value">{wordsPerMinute !== null ? `${wordsPerMinute} wpm` : "—"}</p>
            </div>
            <div className="session-complete-stat">
              <span className="session-complete-stat-icon" style={{ background: "var(--svara-mint-soft)", color: "#2c6e58" }}>
                <Gauge className="w-4 h-4" />
              </span>
              <p className="session-complete-stat-label">Confidence</p>
              <p className="session-complete-stat-value">{confidencePct !== null ? `${Math.round(confidencePct)}%` : "N/A"}</p>
            </div>
          </div>
          {confidencePct === null && (
            <p className="exercise-sub" style={{ margin: "-8px 0 14px" }}>
              Model confidence isn't available from this backend version — everything else on this
              screen is still real.
            </p>
          )}

          {suggestion && navigate && (
            <button className="analysis-suggested-row" onClick={() => navigate(suggestion.path)}>
              <span className="analysis-suggested-icon">
                <Sparkles className="w-4 h-4" />
              </span>
              <span style={{ flex: 1 }}>
                <span className="analysis-suggested-title">{suggestion.label}</span>
                <span className="analysis-suggested-sub">{suggestion.sub}</span>
              </span>
              <ArrowRight className="w-4 h-4" style={{ color: "#5c8f80" }} />
            </button>
          )}

          <div className="analysis-card">
            <span className="sentence-label">Your recording</span>
            <p className="exercise-sub" style={{ margin: "4px 0 8px" }}>
              This is your unmodified recording.
            </p>
            <audio src={recorder.audioURL} controls style={{ width: "100%" }} />
          </div>

          <div className="analysis-card">
            <span className="sentence-label">Voice reconstruction</span>
            <p className="exercise-sub" style={{ margin: "4px 0 8px" }}>
              Save a clear reference clip, then hear the corrected sentence in your voice.
            </p>
            <VoiceCloneReplay
              recording={recorder.blobRef.current}
              targetText={targetText.trim() || recognizedText}
            />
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

          <button className="recorder-btn recorder-btn-primary" onClick={reset}>
            Try another recording
          </button>
        </div>
      )}
    </div>
  );
}
