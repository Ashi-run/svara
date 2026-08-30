import { useState } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import { getWaveformPeaks } from "../../lib/waveform";
import { computeAudioMetrics } from "../../lib/audioMetrics";
import WaveformOverlay from "./WaveformOverlay";

function MetricsPanel({ metrics, label }) {
  if (!metrics) return null;
  return (
    <div className="analysis-card">
      <span className="sentence-label">{label} — locally computed metrics</span>
      <div className="metrics-grid">
        <div className="metric-cell">
          <span className="metric-value">{metrics.durationSec.toFixed(2)}s</span>
          <span className="metric-label">Duration</span>
        </div>
        <div className="metric-cell">
          <span className="metric-value">{(metrics.rms * 100).toFixed(1)}%</span>
          <span className="metric-label">RMS energy</span>
        </div>
        <div className="metric-cell">
          <span className="metric-value">{(metrics.peakAmplitude * 100).toFixed(1)}%</span>
          <span className="metric-label">Peak amplitude</span>
        </div>
        <div className="metric-cell">
          <span className="metric-value metric-value-text">{metrics.pitchTrend}</span>
          <span className="metric-label">Pitch trend</span>
        </div>
      </div>
    </div>
  );
}

export default function WaveformCompare({ onBack }) {
  const referenceRecorder = useRecorder();
  const attemptRecorder = useRecorder();

  const [referencePeaks, setReferencePeaks] = useState(null);
  const [attemptPeaks, setAttemptPeaks] = useState(null);
  const [referenceMetrics, setReferenceMetrics] = useState(null);
  const [attemptMetrics, setAttemptMetrics] = useState(null);
  const [decoding, setDecoding] = useState(false);

  const stopReference = async () => {
    referenceRecorder.stop();
  };

  const stopAttempt = async () => {
    attemptRecorder.stop();
  };

  // decode whichever blob just finished into peaks + real metrics for display
  const decodeReference = async () => {
    if (!referenceRecorder.blobRef.current) return;
    setDecoding(true);
    try {
      const blob = referenceRecorder.blobRef.current;
      const [peaks, metrics] = await Promise.all([
        getWaveformPeaks(blob),
        computeAudioMetrics(blob),
      ]);
      setReferencePeaks(peaks);
      setReferenceMetrics(metrics);
    } finally {
      setDecoding(false);
    }
  };

  const decodeAttempt = async () => {
    if (!attemptRecorder.blobRef.current) return;
    setDecoding(true);
    try {
      const blob = attemptRecorder.blobRef.current;
      const [peaks, metrics] = await Promise.all([
        getWaveformPeaks(blob),
        computeAudioMetrics(blob),
      ]);
      setAttemptPeaks(peaks);
      setAttemptMetrics(metrics);
    } finally {
      setDecoding(false);
    }
  };

  const resetAll = () => {
    referenceRecorder.reset();
    attemptRecorder.reset();
    setReferencePeaks(null);
    setAttemptPeaks(null);
    setReferenceMetrics(null);
    setAttemptMetrics(null);
  };

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Waveform Comparison</h2>
      <p className="exercise-sub">
        A parent, therapist, or the patient records a reference sample once, then compares
        later attempts against it visually and by real, locally computed audio metrics.
      </p>

      <div className="waveform-section">
        <span className="sentence-label">Step 1 — Reference sample</span>
        {referenceRecorder.micError && <p className="mic-error">{referenceRecorder.micError}</p>}
        {referenceRecorder.status === "idle" && (
          <button onClick={referenceRecorder.start}>● Record reference</button>
        )}
        {referenceRecorder.status === "recording" && (
          <button className="stop-btn" onClick={stopReference}>
            Stop
          </button>
        )}
        {referenceRecorder.status === "recorded" && !referencePeaks && (
          <button onClick={decodeReference} disabled={decoding}>
            {decoding ? "Processing…" : "Use this reference"}
          </button>
        )}
        {referencePeaks && <p className="upload-success">Reference set ✓</p>}
        <MetricsPanel metrics={referenceMetrics} label="Reference" />
      </div>

      {referencePeaks && (
        <div className="waveform-section">
          <span className="sentence-label">Step 2 — Your attempt</span>
          {attemptRecorder.micError && <p className="mic-error">{attemptRecorder.micError}</p>}
          {attemptRecorder.status === "idle" && (
            <button onClick={attemptRecorder.start}>● Record attempt</button>
          )}
          {attemptRecorder.status === "recording" && (
            <button className="stop-btn" onClick={stopAttempt}>
              Stop
            </button>
          )}
          {attemptRecorder.status === "recorded" && !attemptPeaks && (
            <button onClick={decodeAttempt} disabled={decoding}>
              {decoding ? "Processing…" : "Compare"}
            </button>
          )}
          <MetricsPanel metrics={attemptMetrics} label="Attempt" />
        </div>
      )}

      {(referencePeaks || attemptPeaks) && (
        <div className="waveform-display">
          <span className="sentence-label">
            Overlay — grey is the reference, teal is the attempt
          </span>
          <WaveformOverlay referencePeaks={referencePeaks} attemptPeaks={attemptPeaks} />
        </div>
      )}

      {(referencePeaks || attemptPeaks) && (
        <button className="rerecord-btn" onClick={resetAll}>
          Start over
        </button>
      )}
    </div>
  );
}
