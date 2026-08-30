import { useState, useRef, useEffect } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import { markPracticeToday } from "../../lib/streaks";
import { getWaveformPeaks } from "../../lib/waveform";
import ProfessionalRecorder from "../../components/ProfessionalRecorder";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

function MiniWaveform({ peaks, color }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !peaks) return;
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    const mid = height / 2;
    const barWidth = width / peaks.length;
    ctx.fillStyle = color;
    peaks.forEach((p, i) => {
      const barHeight = Math.max(1, p * (height - 8));
      ctx.fillRect(i * barWidth, mid - barHeight / 2, Math.max(1, barWidth - 1), barHeight);
    });
  }, [peaks, color]);
  return <canvas ref={canvasRef} width={280} height={80} className="waveform-canvas" />;
}

export default function VoiceReconstruction({ onBack }) {
  const recorder = useRecorder();
  const mediaStreamRef = useRef(null);
  const [phase, setPhase] = useState("idle"); // idle | processing | done | error
  const [recognizedText, setRecognizedText] = useState("");
  const [reconstructedUrl, setReconstructedUrl] = useState(null);
  const [isStub, setIsStub] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  const [beforePeaks, setBeforePeaks] = useState(null);
  const [afterPeaks, setAfterPeaks] = useState(null);

  const handleReconstruct = async () => {
    if (!recorder.blobRef.current) return;
    setPhase("processing");
    setErrorMsg(null);

    const originalBlob = recorder.blobRef.current;
    const form = new FormData();
    form.append("audio", originalBlob, "recording.wav");

    try {
      const [res, originalPeaks] = await Promise.all([
        fetch(`${API_URL}/api/reconstruct`, { method: "POST", body: form }),
        getWaveformPeaks(originalBlob),
      ]);
      if (!res.ok) throw new Error(`Backend returned ${res.status}`);

      const rawText = res.headers.get("X-Recognized-Text") || "";
      const stubFlag = res.headers.get("X-Reconstruction-Status") === "stub";
      const audioBlob = await res.blob();
      const reconstructedPeaks = await getWaveformPeaks(audioBlob);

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
        <button onClick={handleReconstruct}>Transcribe &amp; Reconstruct</button>
      )}
      {phase === "processing" && (
        <div className="processing-indicator">
          <span className="processing-dot" />
          <span className="processing-dot" />
          <span className="processing-dot" />
          <span className="processing-label">Transcribing with cleft-adapted model…</span>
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
              <MiniWaveform peaks={beforePeaks} color="rgba(154, 150, 141, 0.75)" />
              <audio controls src={recorder.audioURL} />
            </div>
            <div className="before-after-col">
              <span className="sentence-label">{isStub ? "After (stub)" : "After"}</span>
              <MiniWaveform peaks={afterPeaks} color="rgba(62, 107, 100, 0.85)" />
              <audio controls src={reconstructedUrl} />
            </div>
          </div>

          <button onClick={reset}>Try another recording</button>
        </div>
      )}
    </div>
  );
}
