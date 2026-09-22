import { useEffect, useState } from "react";
import { getAllSessionHistory } from "../lib/db";
import { groupHistoryByWord } from "../lib/wordGroups";
import { getScoreStatus } from "../lib/scoreLanguage";
import { ChevronRight } from "lucide-react";

/**
 * The Progress "hero" feature: a tappable list of every word/sentence
 * practiced more than once, each row showing attempt count and latest
 * score. Tapping opens WordDetailPage (Batch 3) for the full first/mid/
 * latest comparison with waveform, playback, transcript, and trend - kept
 * as its own route rather than an inline accordion, so the same rich view
 * is reachable from both Progress and Home's improvement teaser.
 */
export default function RecordingComparison({ onOpenWord }) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAllSessionHistory()
      .then((rows) => {
        const result = groupHistoryByWord(rows).sort(
          (a, b) => new Date(b.entries.at(-1).date) - new Date(a.entries.at(-1).date)
        );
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
          const latest = g.entries.at(-1);
          const status = getScoreStatus({
            accuracyPct: latest.accuracyPct,
            recognizedText: latest.recognizedText,
            durationSec: latest.durationSec,
          });
          return (
            <button key={g.key} className="comparison-row" onClick={() => onOpenWord?.(g.label)}>
              <div>
                <p className="comparison-row-word">{g.label}</p>
                <p className="comparison-row-count">{g.entries.length} attempts</p>
              </div>
              <div className="comparison-row-right">
                <span className={`score-status-inline score-status-${status.tone}`}>{status.label}</span>
                <ChevronRight className="w-4 h-4" style={{ color: "#9a968d" }} />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
