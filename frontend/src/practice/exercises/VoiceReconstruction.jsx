import { useState, useRef } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import { markPracticeToday } from "../../lib/streaks";
import { getWaveformPeaks } from "../../lib/waveform";
import { useBackendHealth } from "../../hooks/useBackendHealth";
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

export default function VoiceReconstruction({ onBack }) {
  const recorder = useRecorder();
  const mediaStreamRef = useRef(null);
  const beforeAudioRef = useRef(null);
  const afterAudioRef = useRef(null);
  const { status: backendStatus } = useBackendHealth();

  // idle | uploading | whisper-processing | done | error
  const [phase, setPhase] = useState("idle");
  const [uploadPct, setUploadPct] = useState(0);
  const [recognizedText, setRecognizedText] = useState("");
  const [reconstructedUrl, setReconstructedUrl] = useState(null);
  const [isStub, setIsStub] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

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

    try {
      const originalPeaksPromise = getWaveformPeaks(originalBlob);

      const res = await postWithProgress(`${API_URL}/api/reconstruct`, form, (pct) => {
        setUploadPct(pct);
        // Real upload finished, but the response hasn't arrived yet - the
        // server is now actually running Whisper. This is a genuine state
        // transition, not a timer guess.
        if (pct >= 1) setPhase("whisper-processing");
      });

      const rawText = res.getHeader("X-Recognized-Text") || "";
      const stubFlag = res.getHeader("X-Reconstruction-Status") === "stub";
      const audioBlob = res.blob;
      const [originalPeaks, reconstructedPeaks] = await Promise.all([
        originalPeaksPromise,
        getWaveformPeaks(audioBlob),
      ]);

      setRecognizedText(decodeURIComponent(rawText));
      setIsStub(stubFlag);
      setReconstructedUrl(URL.createObjectURL(audioBlob));
      setBeforePeaks(originalPeaks);
      setAfterPeaks(reconstructedPeaks);
      setPhase("done");
      markPracticeToday();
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
            <p className="mono-text">{recognizedText}</p>
          </div>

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
