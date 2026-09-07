import { useState, useRef } from "react";
import { CheckCircle2, Cpu } from "lucide-react";
import { useRecorder } from "../../hooks/useRecorder";
import { markPracticeToday } from "../../lib/streaks";
import { wordLevelDiff } from "../../lib/wordDiff";
import { useBackendHealth } from "../../hooks/useBackendHealth";
import { addSessionResult } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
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
  };

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Voice Reconstruction</h2>
      <p className="exercise-sub">
        Record a sentence in your own voice. It's transcribed with your cleft-adapted
        fine-tuned model.
      </p>
      <div className="stub-banner">
        Reconstruction (clean, non-nasal speech played back in your own voice) is coming
        next phase. This screen currently shows real transcription only — no corrected
        audio is generated or faked.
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
                ? "Checking backend connection…"
                : backendStatus === "adapter-missing"
                ? "Backend is up, but no trained adapter is loaded yet — see the status indicator in the top bar."
                : "Backend isn't reachable — see the status indicator in the top bar."}
            </p>
          )}
        </>
      )}

      {phase === "uploading" && (
        <div className="processing-indicator-v2">
          <p className="processing-heading">Uploading recording…</p>
          <div className="processing-bar-track">
            <div
              className="processing-bar-fill processing-bar-fill-determinate"
              style={{ width: `${Math.round(uploadPct * 100)}%` }}
            />
          </div>
          <p className="processing-model-label">{Math.round(uploadPct * 100)}%</p>
        </div>
      )}
      {phase === "whisper-processing" && (
        <div className="processing-indicator-v2">
          <p className="processing-heading">Analyzing speech…</p>
          <div className="processing-bar-track">
            <div className="processing-bar-fill" />
          </div>
          <p className="processing-model-label">Whisper Processing</p>
        </div>
      )}

      {phase === "done" && (
        <div className="analysis-block">
          <div className="analysis-card">
            <span className="sentence-label">Transcribed text (cleft-adapted ASR)</span>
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

          {accuracyPct !== null ? (
            <div className="analysis-card">
              <span className="sentence-label">Accuracy vs. your target</span>
              <p className="reconstruct-score">{accuracyPct}%</p>
            </div>
          ) : (
            <p className="exercise-sub">
              No target text was set, so no accuracy score is shown — the transcription
              above is still real.
            </p>
          )}

          <div className="analysis-card">
            <span className="sentence-label">Prototype playback (your original recording)</span>
            <p className="exercise-sub" style={{ margin: "4px 0 8px" }}>
              This is your unmodified recording, not corrected audio — voice reconstruction
              hasn't been built yet.
            </p>
            <audio src={recorder.audioURL} controls style={{ width: "100%" }} />
          </div>

          {/* Model info card - "show LoRA is actually working", from real /health data */}
          <div className="model-info-card">
            <Cpu className="w-4 h-4 shrink-0" />
            <div>
              <p className="model-info-title">
                {backendDetail?.model_name || "Whisper"} + {backendDetail?.adapter_type || "adapter"}
                <CheckCircle2 className="w-3.5 h-3.5 inline ml-1 text-[#3E6B64]" />
              </p>
              <p className="model-info-sub">
                Fine-tuned adapter active
                {backendDetail?.load_seconds ? ` · loaded in ${backendDetail.load_seconds}s at startup` : ""}
              </p>
            </div>
          </div>

          <button onClick={reset}>Try another recording</button>
        </div>
      )}
    </div>
  );
}
