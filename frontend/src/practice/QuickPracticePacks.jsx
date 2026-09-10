import { useEffect, useState } from "react";
import { useRecorder } from "../hooks/useRecorder";
import { markPracticeToday } from "../lib/streaks";
import { getAllSessionHistory } from "../lib/db";
import { getRecommendations } from "../lib/recommendedWords";
import WordPracticeCore from "./session/WordPracticeCore";
import practiceDecks from "../data/practiceDecks.json";

/**
 * Replaces the "browse a category, add words one by one, come back later
 * and practice" flow with: tap a pack, start practicing the first item
 * immediately. This is the #1 flagged UX problem from the product audit
 * (Phase 1) - no patient, especially a child, will complete a two-step
 * setup before they get to actually practice.
 *
 * Reuses WordPracticeCore (extracted from DeckBuilder in this same batch)
 * for the actual recording screen, so there is exactly one implementation
 * of "record this word and hear it back" in the whole app.
 */
export default function QuickPracticePacks({ onBack, onOpenCustomDeck }) {
  const [pack, setPack] = useState(null); // category object, or null
  const [index, setIndex] = useState(0);
  const [recommended, setRecommended] = useState(null); // null until there's enough real history to rank
  const recorder = useRecorder();

  useEffect(() => {
    getAllSessionHistory()
      .then((rows) => {
        const { hasEnoughData, words } = getRecommendations(rows);
        if (hasEnoughData && words.length > 0) {
          setRecommended({
            name: "Recommended for you",
            words: words.map((w) => w.word),
            sentences: [],
          });
        }
      })
      .catch(() => {});
  }, []);

  const items = pack ? [...pack.words, ...pack.sentences] : [];
  const current = items[index];

  const startPack = (category) => {
    setPack(category);
    setIndex(0);
    recorder.reset();
  };

  const next = () => {
    markPracticeToday();
    recorder.reset();
    if (index + 1 < items.length) {
      setIndex(index + 1);
    } else {
      setPack(null);
    }
  };

  if (pack && current) {
    return (
      <WordPracticeCore
        target={{ text: current }}
        title={pack.name}
        subtitle={`${index + 1} of ${items.length} · Say this out loud`}
        backLabel="Back to packs"
        onBack={() => setPack(null)}
        recorder={recorder}
        onDone={next}
        doneLabel={index + 1 < items.length ? "Next" : "Finish pack"}
      />
    );
  }

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Quick Practice Packs</h2>
      <p className="exercise-sub">
        Tap a pack to start practicing right away - no setup, no word list to build first.
      </p>

      <div className="deck-category-grid">
        {practiceDecks.categories.map((c) => (
          <button key={c.name} className="deck-category-btn" onClick={() => startPack(c)}>
            {c.name}
            <span className="deck-category-count">{c.words.length + c.sentences.length} items</span>
          </button>
        ))}
      </div>

      {recommended && (
        <button className="recommended-pack-card" onClick={() => startPack(recommended)}>
          <div>
            <span className="recommended-pack-badge">Recommended for you</span>
            <p className="dashboard-exercise-title" style={{ margin: "6px 0 0" }}>
              {recommended.words.slice(0, 3).join(", ")}
            </p>
            <p className="exercise-sub" style={{ margin: "2px 0 0" }}>Based on your recent scores</p>
          </div>
        </button>
      )}

      {onOpenCustomDeck && (
        <button
          className="back-btn"
          style={{ marginTop: 14, alignSelf: "center" }}
          onClick={onOpenCustomDeck}
        >
          + Build your own word list instead
        </button>
      )}
    </div>
  );
}
