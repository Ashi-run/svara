function normalize(text) {
  return (text || "").trim().toLowerCase();
}

/**
 * Real per-category progress from actual saved session-history rows -
 * matches each category's word/sentence list against
 * targetText/promptText the same way lib/wordGroups.js and
 * lib/recommendedWords.js already do, so a category card can honestly
 * show "12 of 70 practiced" and an average accuracy instead of a
 * meaningless static number. Returns nulls (not zeros) for accuracy when
 * there's genuinely no scored attempt yet, so the UI can say "not started"
 * rather than "0%".
 */
export function computeCategoryProgress(history, category) {
  const itemSet = new Set([...category.words, ...category.sentences].map(normalize));
  const scored = [];
  const practicedKeys = new Set();

  for (const row of history) {
    const key = normalize(row.targetText || row.promptText);
    if (!itemSet.has(key)) continue;
    practicedKeys.add(key);
    if (typeof row.accuracyPct === "number") scored.push(row.accuracyPct);
  }

  const avgAccuracy = scored.length ? Math.round(scored.reduce((s, v) => s + v, 0) / scored.length) : null;

  return {
    practicedCount: practicedKeys.size,
    totalCount: itemSet.size,
    avgAccuracy,
  };
}
