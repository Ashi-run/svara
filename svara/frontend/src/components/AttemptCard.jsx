import { useEffect, useMemo, useRef, useState } from "react";
import { getWaveformPeaks } from "../lib/waveform";
import { getScoreStatus } from "../lib/scoreLanguage";
import PlaybackWaveform from "./PlaybackWaveform";

export function timeAgo(dateStr) {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

/**
 * One recording card: waveform (if decodable), playback, transcript,
 * accuracy, timestamp. Extracted out of RecordingComparison.jsx (Phase 5,
 * Batch 0) so both RecordingComparison's inline expand and the future
 * WordDetailPage (Batch 3) render identical cards from one implementation.
 */
export default function AttemptCard({ label, entry }) {
  const mediaRef = useRef(null);
  const [peaks, setPeaks] = useState(null);
  const [decodeFailed, setDecodeFailed] = useState(false);
  const blob = entry.audioBlob || entry.videoBlob;
  const isVideo = !!entry.videoBlob;

  const mediaURL = useMemo(() => {
    // Some browsers have known bugs deserializing Blobs stored in
    // IndexedDB (notably older Safari/WebKit) - if what comes back isn't
    // actually a Blob, URL.createObjectURL throws synchronously, during
    // render, fully uncaught. That's a very plausible source of an
    // intermittent (not every-time) Progress-page crash, since it only
    // happens when a particular browser + a particular saved record
    // combine badly. Guard it instead of trusting the stored value's shape.
    if (!blob || !(blob instanceof Blob)) return null;
    try {
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }, [blob]);
  useEffect(() => () => mediaURL && URL.revokeObjectURL(mediaURL), [mediaURL]);

  useEffect(() => {
    let cancelled = false;
    if (!blob || !(blob instanceof Blob)) return;
    getWaveformPeaks(blob)
      .then((p) => !cancelled && setPeaks(p))
      .catch(() => !cancelled && setDecodeFailed(true));
    return () => {
      cancelled = true;
    };
  }, [blob]);

  return (
    <div className="attempt-card">
      <div className="attempt-card-head">
        <span className="attempt-card-label">{label}</span>
        <span className="attempt-card-time">{timeAgo(entry.date)}</span>
      </div>

      {mediaURL && !isVideo && (
        <>
          <audio ref={mediaRef} src={mediaURL} controls style={{ width: "100%", height: 32 }} />
          {peaks && !decodeFailed && (
            <div style={{ marginTop: 6 }}>
              <PlaybackWaveform peaks={peaks} audioRef={mediaRef} />
            </div>
          )}
        </>
      )}
      {mediaURL && isVideo && (
        <video ref={mediaRef} src={mediaURL} controls playsInline style={{ width: "100%", borderRadius: 10 }} />
      )}
      {!mediaURL && <p className="exercise-sub" style={{ margin: "4px 0" }}>No recording saved for this attempt.</p>}

      {entry.recognizedText && (
        <p className="mono-text" style={{ fontSize: 12, margin: "6px 0 0" }}>
          "{entry.recognizedText}"
        </p>
      )}

      <div className="attempt-card-foot">
        {(() => {
          const status = getScoreStatus({
            accuracyPct: entry.accuracyPct,
            recognizedText: entry.recognizedText,
            durationSec: entry.durationSec,
          });
          return (
            <span className={`score-status-inline score-status-${status.tone}`}>
              {status.label}
              {typeof entry.accuracyPct === "number" && ` · ${Math.round(entry.accuracyPct)}%`}
            </span>
          );
        })()}
        {entry.exercise && <span className="attempt-card-exercise">{entry.exercise}</span>}
      </div>
    </div>
  );
}
