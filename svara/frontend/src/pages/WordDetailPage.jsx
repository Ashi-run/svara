import { useEffect, useState } from "react";
import { getAllSessionHistory } from "../lib/db";
import AttemptCard from "../components/AttemptCard";
import BarTrendChart from "../components/BarTrendChart";

function normalizeWord(text) {
  return (text || "").trim().toLowerCase();
}

/**
 * The rich version of the word-comparison story from the Phase 3 wireframe:
 * every attempt at one word/sentence, oldest first, each with real
 * waveform/playback/transcript/accuracy (AttemptCard, shared with
 * RecordingComparison), a trend chart, and an honest "best score" callout
 * computed from the actual numbers - never a fabricated claim.
 */
export default function WordDetailPage({ word, onBack }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const key = normalizeWord(word);

  useEffect(() => {
    getAllSessionHistory()
      .then((rows) => {
        const matching = rows
          .filter((r) => normalizeWord(r.targetText || r.promptText) === key)
          .sort((a, b) => new Date(a.date) - new Date(b.date));
        setEntries(matching);
      })
      .catch(() => setEntries([]))
      .finally(() => setLoading(false));
  }, [key]);

  const scored = entries.map((e) => e.accuracyPct).filter((n) => typeof n === "number");
  const isBestYet =
    scored.length >= 2 && scored.at(-1) === Math.max(...scored) && scored.at(-1) > scored[0];

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back
      </button>
      <h2 style={{ textTransform: "capitalize" }}>{word}</h2>

      {loading && <p className="exercise-sub">Loading attempt history…</p>}

      {!loading && entries.length === 0 && (
        <p className="exercise-sub">No saved attempts found for this word.</p>
      )}

      {!loading && entries.length > 0 && (
        <>
          {scored.length >= 2 && (
            <div style={{ margin: "8px 0 16px" }}>
              <BarTrendChart
                data={scored.map((v, i) => ({
                  label: i === 0 ? "1st" : i === scored.length - 1 ? "Latest" : `${i + 1}`,
                  value: v,
                }))}
                showAverage
              />
            </div>
          )}

          {isBestYet && (
            <div className="session-feedback" style={{ marginBottom: 14 }}>
              Best score yet — {Math.round(scored.at(-1) - scored[0])} points better than your
              first attempt.
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {entries.map((entry, i) => (
              <AttemptCard
                key={entry.id || i}
                label={i === 0 ? "First attempt" : i === entries.length - 1 ? "Latest" : `Attempt ${i + 1}`}
                entry={entry}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
