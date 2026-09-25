import practiceDecks from "../data/practiceDecks.json";
import sentences from "../mock/sentences.json";

/**
 * Merges the two duplicate "pick a category, start practicing" entry
 * points that used to exist separately - QuickPracticePacks.jsx (browsed
 * practiceDecks.json's word/sentence categories) and
 * PhonemeFocusPractice.jsx (browsed sentences.json's compensatory
 * error-pattern categories) - into one combined list that backs the new
 * Practice Library screen. No data is dropped: every category either file
 * used to show is still here, just under one roof instead of two.
 *
 * `difficulty` is real, static SLP domain metadata (which sound classes
 * are typically easier/harder for CLP speech) - the same kind of
 * category-level fact articulationTips.js already uses, not a per-user
 * fabricated score. `illustration` keys into components/Illustration.jsx's
 * fallback icon set (or a real dropped-in asset of the same name later).
 */
const WORD_CATEGORY_META = {
  Bilabials: { difficulty: "Beginner", illustration: "lips", description: "Lip-closure sounds like p, b, and m." },
  Alveolars: { difficulty: "Beginner", illustration: "tongue", description: "Tongue-tip sounds like t, d, and n." },
  "Daily Conversation": { difficulty: "Intermediate", illustration: "conversation", description: "Everyday words and phrases." },
  Food: { difficulty: "Beginner", illustration: "food", description: "Words about meals and snacks." },
  Family: { difficulty: "Beginner", illustration: "family", description: "Words about people at home." },
  School: { difficulty: "Intermediate", illustration: "school", description: "Words for the classroom and school day." },
  Numbers: { difficulty: "Intermediate", illustration: "numbers", description: "Counting words and number names." },
  "Difficult CLP sounds": {
    difficulty: "Advanced",
    illustration: "difficult",
    label: "Difficult Sounds",
    description: "The sound classes CLP speech finds hardest.",
  },
};

// Exported so other screens (e.g. Speech Mirror's "Current Exercise" card)
// can show the same real category description instead of re-describing
// the same three patterns with different wording.
export const PATTERN_META = {
  "glottal-stop": {
    label: "Glottal Stops",
    difficulty: "Advanced",
    illustration: "glottal",
    description: "Plosives (p, b, t, d, k, g) replaced with a glottal catch.",
  },
  "pharyngeal-fricative": {
    label: "Pharyngeal Fricatives",
    difficulty: "Advanced",
    illustration: "pharyngeal",
    description: "Sibilants (s, sh, z) produced further back in the throat.",
  },
  "hypernasal-vowel": {
    label: "Hypernasal Vowels",
    difficulty: "Advanced",
    illustration: "hypernasal",
    description: "Vowels with excess nasal resonance from incomplete VP closure.",
  },
};

// Cycled onto each card so the library reads as colorful, distinct
// journeys (redesign color-system doc) rather than one repeated accent.
const ACCENTS = [
  { color: "var(--svara-sky)", soft: "var(--svara-sky-soft)" },
  { color: "var(--svara-coral)", soft: "var(--svara-coral-soft)" },
  { color: "#4fae8e", soft: "var(--svara-mint-soft)" },
  { color: "var(--svara-lavender)", soft: "var(--svara-lavender-soft)" },
  { color: "#c1943a", soft: "var(--svara-yellow-soft)" },
  { color: "#c1793a", soft: "var(--svara-peach-soft)" },
];

function buildWordCategories() {
  return practiceDecks.categories.map((c, i) => {
    const meta = WORD_CATEGORY_META[c.name] || {};
    return {
      id: `deck:${c.name}`,
      kind: "deck",
      name: meta.label || c.name,
      description: meta.description || "",
      difficulty: meta.difficulty || "Intermediate",
      illustration: meta.illustration || "map",
      accent: ACCENTS[i % ACCENTS.length],
      words: c.words,
      sentences: c.sentences || [],
      totalCount: c.words.length + (c.sentences?.length || 0),
    };
  });
}

function buildPatternCategories() {
  const ids = [...new Set(sentences.map((s) => s.targetPhoneme))];
  return ids.map((id, i) => {
    const meta = PATTERN_META[id] || { label: id, difficulty: "Advanced", illustration: "difficult", description: "" };
    const items = sentences.filter((s) => s.targetPhoneme === id).map((s) => s.text);
    return {
      id: `pattern:${id}`,
      kind: "pattern",
      name: meta.label,
      description: meta.description,
      difficulty: meta.difficulty,
      illustration: meta.illustration,
      accent: ACCENTS[(i + 2) % ACCENTS.length],
      words: items, // treated the same as a word list by the runner
      sentences: [],
      totalCount: items.length,
    };
  });
}

/** The full merged Practice Library category list. */
export function getPracticeLibraryCategories() {
  return [...buildWordCategories(), ...buildPatternCategories()];
}

/**
 * How many items this category's session opens with - capped so "tap
 * once, start immediately" stays a quick session rather than working
 * through an entire 70-word deck in one sitting. Words first, then a
 * couple of full sentences for categories that have them.
 */
export function getSessionItems(category, { maxWords = 6, maxSentences = 2 } = {}) {
  return [...category.words.slice(0, maxWords), ...category.sentences.slice(0, maxSentences)];
}
