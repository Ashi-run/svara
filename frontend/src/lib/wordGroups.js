function normalizeWord(text) {
  return (text || "").trim().toLowerCase();
}

/**
 * Groups session-history entries by the word/sentence they were practicing.
 * Extracted out of RecordingComparison.jsx (Batch 3) so the same grouping
 * logic backs three consumers - RecordingComparison's list, Home's "hear
 * your improvement" teaser, and WordDetailPage - without three copies of
 * the same query drifting apart.
 */
export function groupHistoryByWord(history, { minAttempts = 2 } = {}) {
  const byWord = new Map();
  for (const r of history) {
    const key = normalizeWord(r.targetText || r.promptText);
    if (!key) continue;
    if (!byWord.has(key)) byWord.set(key, []);
    byWord.get(key).push(r);
  }
  return [...byWord.entries()]
    .map(([key, entries]) => {
      const sorted = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date));
      return { key, label: sorted[0].targetText || sorted[0].promptText, entries: sorted };
    })
    .filter((g) => g.entries.length >= minAttempts);
}

/**
 * Picks the single word with the largest genuine improvement (latest
 * accuracy minus first accuracy), for Home's one-line "hear yourself
 * improve" teaser. Returns null if nothing qualifies - no fabricated
 * example when there isn't real repeated-practice data yet.
 */
export function getBestImprovement(groups) {
  let best = null;
  for (const g of groups) {
    const first = g.entries[0];
    const latest = g.entries.at(-1);
    if (typeof first.accuracyPct !== "number" || typeof latest.accuracyPct !== "number") continue;
    const delta = latest.accuracyPct - first.accuracyPct;
    if (delta <= 0) continue;
    if (!best || delta > best.delta) {
      best = { group: g, first, latest, delta };
    }
  }
  return best;
}
