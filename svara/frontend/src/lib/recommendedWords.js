/**
 * Pure functions - no fetching, no side effects. Callers (Batch 7:
 * SoundTargetStep, QuickPracticePacks' "Recommended for you" pack) pass in
 * whatever getAllSessionHistory() returned; this module never talks to
 * IndexedDB itself, so it stays trivially testable and there is no second
 * copy of "what happened in past sessions" to go stale.
 *
 * No entries here are invented - every result traces back to a real saved
 * accuracyPct or erroredSounds value from a real recorded attempt. If there
 * isn't enough history to say anything meaningful, these return an empty
 * result and the caller shows nothing rather than a fake ranking.
 */

const MIN_ATTEMPTS_FOR_RECOMMENDATIONS = 5;

function normalize(text) {
  return (text || "").trim().toLowerCase();
}

/**
 * Ranks practiced words/sentences by their most recent accuracy, lowest
 * first - these are the words worth another look, using only the actual
 * scores already saved.
 */
export function getWeakWords(history, { limit = 5 } = {}) {
  const byWord = new Map();
  for (const entry of history) {
    const key = normalize(entry.targetText || entry.promptText);
    if (!key || typeof entry.accuracyPct !== "number") continue;
    const list = byWord.get(key) || [];
    list.push(entry);
    byWord.set(key, list);
  }

  return [...byWord.entries()]
    .map(([_key, entries]) => {
      const sorted = [...entries].sort((a, b) => new Date(b.date) - new Date(a.date));
      return {
        word: sorted[0].targetText || sorted[0].promptText,
        recentAccuracy: sorted[0].accuracyPct,
        attempts: entries.length,
      };
    })
    .sort((a, b) => a.recentAccuracy - b.recentAccuracy)
    .slice(0, limit);
}

/**
 * Tallies erroredSounds across all saved attempts (currently populated by
 * Phoneme Error Breakdown) and returns the most frequently flagged sounds.
 */
export function getWeakSounds(history, { limit = 3 } = {}) {
  const counts = new Map();
  for (const entry of history) {
    for (const sound of entry.erroredSounds || []) {
      const key = normalize(sound);
      if (!key) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([sound, count]) => ({ sound, count }));
}

/**
 * Combined entry point for the UI: also reports whether there's enough
 * history to recommend anything at all, so a brand-new patient sees
 * nothing (not a meaningless ranking of 1 attempt) instead of a fake-looking
 * recommendation on day one.
 */
export function getRecommendations(history) {
  const scoredAttempts = history.filter((e) => typeof e.accuracyPct === "number");
  const hasEnoughData = scoredAttempts.length >= MIN_ATTEMPTS_FOR_RECOMMENDATIONS;
  if (!hasEnoughData) {
    return { hasEnoughData: false, words: [], sounds: [] };
  }
  return {
    hasEnoughData: true,
    words: getWeakWords(history),
    sounds: getWeakSounds(history),
  };
}
