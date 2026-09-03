import { useState, useRef } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import { markPracticeToday } from "../../lib/streaks";
import { getWaveformPeaks } from "../../lib/waveform";
import { wordLevelDiff } from "../../lib/wordDiff";
import { useBackendHealth } from "../../hooks/useBackendHealth";
import { addSessionResult, getSetting, setSetting } from "../../lib/db";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";
import PlaybackWaveform from "../../components/PlaybackWaveform";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

/**
 * POSTs via XMLHttpRequest rather than fetch specifically to get real
 * upload-progress events (xhr.upload.onprogress) - fetch has no equivalent
 * for a single request/response call. onUploadProgress fires with real
 * bytes-sent/bytes-total, not a simulated timer.
 */
function postWithProgress(url, formData, onUploadProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.responseType = "blob";

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onUploadProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({
          blob: xhr.response,
          getHeader: (name) => xhr.getResponseHeader(name),
          status: xhr.status,
        });
      } else {
        reject(new Error(`Backend returned ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error reaching backend"));
    xhr.send(formData);
  });
}

async function getOrCreatePatientId() {
  const existing = await getSetting("localPatientId", null);
  if (existing) return existing;
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let id = "";
  for (let i = 0; i < 6; i++) id += chars[Math.floor(Math.random() * chars.length)];
  const generated = `SVR-${id}`;
  await setSetting("localPatientId", generated);
  return generated;
}

export default function VoiceReconstruction({ onBack }) {
  const recorder = useRecorder();
  const mediaStreamRef = useRef(null);
  const beforeAudioRef = useRef(null);
  const afterAudioRef = useRef(null);
  const { status: backendStatus } = useBackendHealth();

  const [targetText, setTargetText] = useState("");

  // idle | uploading | whisper-processing | done | error
  const [phase, setPhase] = useState("idle");
  const [uploadPct, setUploadPct] = useState(0);
  const [recognizedText, setRecognizedText] = useState("");
  const [reconstructedUrl, setReconstructedUrl] = useState(null);
  const [isStub, setIsStub] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [accuracyPct, setAccuracyPct] = useState(null); // null = no target set, not "0%" or fake 100%
  const [taggedWords, setTaggedWords] = useState(null);

  const [beforePeaks, setBeforePeaks] = useState(null);
  const [afterPeaks, setAfterPeaks] = useState(null);

  const backendReady = backendStatus === "healthy";

  const handleReconstruct = async () => {
    if (!recorder.blobRef.current) return;
    setPhase("uploading");
    setUploadPct(0);
    setErrorMsg(null);

    const originalBlob = recorder.blobRef.current;
    const form = new FormData();
    form.append("audio", originalBlob, "recording.webm");
    if (targetText.trim()) form.append("promptText", targetText.trim());

    try {
      const originalPeaksPromise = getWaveformPeaks(originalBlob);

      const res = await postWithProgress(`${API_URL}/api/reconstruct`, form, (pct) => {
        setUploadPct(pct);
        if (pct >= 1) setPhase("whisper-processing");
      });

      const rawText = res.getHeader("X-Recognized-Text") || "";
      const stubFlag = res.getHeader("X-Reconstruction-Status") === "stub";
      const accHeader = res.getHeader("X-Accuracy-Pct");
      const audioBlob = res.blob;
      const decodedText = decodeURIComponent(rawText);

      const [originalPeaks, reconstructedPeaks] = await Promise.all([
        originalPeaksPromise,
        getWaveformPeaks(audioBlob),
      ]);

      let realAccuracy = null;
      let diff = null;
      if (accHeader !== null && accHeader !== undefined) {
        // Real score, computed server-side by the same _char_level_diff
        // used by /api/transcribe - one canonical scoring method.
        realAccuracy = parseInt(accHeader, 10);
        diff = wordLevelDiff(targetText.trim(), decodedText).taggedWords;
      }

      setRecognizedText(decodedText);
      setIsStub(stubFlag);
      setAccuracyPct(realAccuracy);
      setTaggedWords(diff);
      setReconstructedUrl(URL.createObjectURL(audioBlob));
      setBeforePeaks(originalPeaks);
      setAfterPeaks(reconstructedPeaks);
      setPhase("done");
      markPracticeToday();

      // Fixes a real gap: Reconstruct sessions previously never appeared in
      // Progress / Recent Recordings / accuracy trend at all.
      const patientId = await getOrCreatePatientId();
      addSessionResult({
        patientId,
        promptText: targetText.trim() || null,
        targetText: targetText.trim() || null,
        recognizedText: decodedText,
        accuracyPct: realAccuracy, // null when no target was set - never fabricated
        erroredSounds: [],
        durationSec: recorder.elapsed,
      }).catch(() => {});
    } catch (err) {
      console.error("Voice reconstruction failed:", err);
      setErrorMsg(
        "Couldn't reach the reconstruction backend. Make sure it's running at " + API_URL + "."
      );
      setPhase("error");
    }
  };

  const reset = () => {
    recorder.reset();
    setPhase("idle");
    setUploadPct(0);
    setRecognizedText("");
    setReconstructedUrl(null);
    setBeforePeaks(null);
    setAfterPeaks(null);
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
        Record a sentence in your own voice. It's transcribed with the cleft-adapted
        ASR model, then reconstructed as clean, non-nasal speech in your voice.
      </p>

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
        <ProfessionalRecorder recorder={recorder} mediaStreamRef={mediaStreamRef} />
      )}

      {errorMsg && <p className="mic-error">{errorMsg}</p>}

      {recorder.status === "recorded" && phase === "idle" && (
        <>
          <button onClick={handleReconstruct} disabled={!backendReady}>
            Transcribe &amp; Reconstruct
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
          {isStub && (
            <div className="stub-banner">
              Voice conversion (Chatterbox) isn't built yet — the "after" audio below is
              your original recording, unchanged. The transcription is real, from your
              fine-tuned cleft-adapted model.
            </div>
          )}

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

          <div className="before-after-row">
            <div className="before-after-col">
              <span className="sentence-label">Before</span>
              <PlaybackWaveform
                peaks={beforePeaks}
                audioRef={beforeAudioRef}
                color="rgba(154, 150, 141, 0.9)"
              />
              <audio ref={beforeAudioRef} controls src={recorder.audioURL} />
            </div>
            <div className="before-after-col">
              <span className="sentence-label">{isStub ? "After (stub)" : "After"}</span>
              <PlaybackWaveform
                peaks={afterPeaks}
                audioRef={afterAudioRef}
                color="#3E6B64"
              />
              <audio ref={afterAudioRef} controls src={reconstructedUrl} />
            </div>
          </div>

          <button onClick={reset}>Try another recording</button>
        </div>
      )}
    </div>
  );
}
