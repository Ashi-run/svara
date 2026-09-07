import { useEffect, useMemo, useRef, useState } from "react";
import { getAllSessionHistory } from "../lib/db";
import { getWaveformPeaks } from "../lib/waveform";
import PlaybackWaveform from "./PlaybackWaveform";
import AccuracyTrendChart from "./AccuracyTrendChart";

function timeAgo(dateStr) {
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

function normalizeWord(text) {
  return (text || "").trim().toLowerCase();
}

/** One recording card: waveform (if decodable), playback, accuracy, timestamp. */
function AttemptCard({ label, entry }) {
  const mediaRef = useRef(null);
  const [peaks, setPeaks] = useState(null);
  const [decodeFailed, setDecodeFailed] = useState(false);
  const blob = entry.audioBlob || entry.videoBlob;
  const isVideo = !!entry.videoBlob;

  const mediaURL = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => mediaURL && URL.revokeObjectURL(mediaURL), [mediaURL]);

  useEffect(() => {
    let cancelled = false;
    if (!blob) return;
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
        {typeof entry.accuracyPct === "number" ? (
          <span className="attempt-card-accuracy">{Math.round(entry.accuracyPct)}% accurate</span>
        ) : (
          <span className="attempt-card-accuracy attempt-card-accuracy-muted">No score</span>
        )}
        {entry.exercise && <span className="attempt-card-exercise">{entry.exercise}</span>}
      </div>
    </div>
  );
}

/**
 * The Progress "hero" feature: groups every saved recording by the word or
 * sentence it was practicing, and lets the patient hear their first attempt
 * next to their latest one - real audio/video, real waveforms, real
 * accuracy scores pulled straight from session history. No synthetic
 * "before/after" - if an exercise doesn't save a target word or a blob, it
 * simply doesn't produce a card here (see AttemptCard's own empty state).
 */
export default function RecordingComparison() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    getAllSessionHistory()
      .then((rows) => {
        const byWord = new Map();
        for (const r of rows) {
          const key = normalizeWord(r.targetText || r.promptText);
          if (!key) continue;
          if (!byWord.has(key)) byWord.set(key, []);
          byWord.get(key).push(r);
        }
        const result = [...byWord.entries()]
          .map(([key, entries]) => {
            const sorted = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date));
            return { key, label: sorted[0].targetText || sorted[0].promptText, entries: sorted };
          })
          // Only worth a comparison card once there have been at least 2 attempts.
          .filter((g) => g.entries.length >= 2)
          .sort((a, b) => new Date(b.entries.at(-1).date) - new Date(a.entries.at(-1).date));
        setGroups(result);
      })
      .catch(() => setGroups([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return null;

  if (groups.length === 0) {
    return (
      <div className="analysis-card" style={{ marginBottom: 12 }}>
        <span className="sentence-label">Word comparison</span>
        <p className="exercise-sub" style={{ margin: "6px 0 0" }}>
          Practice the same word or sentence more than once (in any exercise) and it'll show up
          here so you can hear your first attempt next to your latest one.
        </p>
      </div>
    );
  }

  return (
    <div className="analysis-card" style={{ marginBottom: 12 }}>
      <span className="sentence-label">Word comparison — hear your improvement</span>
      <div className="comparison-list" style={{ marginTop: 10 }}>
        {groups.map((g) => {
          const isOpen = expanded === g.key;
          const first = g.entries[0];
          const latest = g.entries.at(-1);
          const mid = g.entries.length >= 3 ? g.entries[Math.floor(g.entries.length / 2)] : null;
          return (
            <div key={g.key} className="comparison-group">
              <button className="comparison-group-header" onClick={() => setExpanded(isOpen ? null : g.key)}>
                <span className="comparison-group-word">{g.label}</span>
                <span className="comparison-group-count">{g.entries.length} attempts</span>
              </button>
              {isOpen && (
                <div className="comparison-cards">
                  <AttemptCard label="First attempt" entry={first} />
                  {mid && <AttemptCard label="Midway" entry={mid} />}
                  <AttemptCard label="Latest" entry={latest} />
                  {(() => {
                    const scored = g.entries.map((e) => e.accuracyPct).filter((n) => typeof n === "number");
                    if (scored.length < 2) return null;
                    return (
                      <div style={{ marginTop: 2 }}>
                        <span className="attempt-card-label">Improvement trend</span>
                        <AccuracyTrendChart points={scored} />
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
