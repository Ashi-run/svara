import practiceDecks from "../data/practiceDecks.json";

/**
 * Maps a target word back to its practiceDecks.json category (the same
 * data source every word list already draws from - no new taxonomy to
 * keep in sync) and returns one real, general articulation cue for that
 * sound class. These are standard SLP cueing phrases for CLP-relevant
 * sound classes, not a per-word fabricated diagnosis - if a word isn't in
 * any known category, callers get null and should fall back to the plain
 * encouragement message rather than a made-up tip.
 */
const CATEGORY_TIPS = {
  Bilabials: "Try pressing both lips together before releasing the sound.",
  Alveolars: "Try touching the tip of your tongue just behind your top front teeth.",
  "Difficult CLP sounds": "Try to let the air flow smoothly and evenly rather than stopping it in your throat.",
};

let wordToCategory = null;
function buildIndex() {
  if (wordToCategory) return wordToCategory;
  wordToCategory = new Map();
  for (const category of practiceDecks.categories || []) {
    for (const word of category.words || []) {
      wordToCategory.set(word.toLowerCase(), category.name);
    }
  }
  return wordToCategory;
}

export function getArticulationTip(targetWord) {
  const index = buildIndex();
  const category = index.get((targetWord || "").toLowerCase().trim());
  if (!category) return null;
  return CATEGORY_TIPS[category] || null;
}
