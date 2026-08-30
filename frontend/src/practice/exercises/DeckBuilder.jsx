import { useEffect, useState } from "react";
import { getDeck, addWord, removeWord } from "../../lib/customDeck";
import { useRecorder } from "../../hooks/useRecorder";
import { markPracticeToday } from "../../lib/streaks";
import practiceDecks from "../../data/practiceDecks.json";

export default function DeckBuilder({ onBack }) {
  const [deck, setDeck] = useState([]);
  const [input, setInput] = useState("");
  const [practicing, setPracticing] = useState(null); // deck entry, or null
  const [browsingCategory, setBrowsingCategory] = useState(null);
  const recorder = useRecorder();

  useEffect(() => {
    setDeck(getDeck());
  }, []);

  const handleAdd = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    setDeck(addWord(input));
    setInput("");
  };

  const handleAddFromBank = (word) => {
    setDeck(addWord(word));
  };

  const handleRemove = (id) => {
    setDeck(removeWord(id));
  };

  const startPracticing = (entry) => {
    recorder.reset();
    setPracticing(entry);
  };

  const finishPracticing = () => {
    markPracticeToday();
    recorder.reset();
    setPracticing(null);
  };

  if (practicing) {
    return (
      <div className="app-shell">
        <button className="back-btn" onClick={() => setPracticing(null)}>
          ← Back to deck
        </button>
        <h2>Custom Word Practice</h2>

        <div className="sentence-card">
          <span className="sentence-label">Say this out loud</span>
          <p className="sentence-text">{practicing.text}</p>
        </div>

        {recorder.micError && <p className="mic-error">{recorder.micError}</p>}

        {recorder.status === "idle" && <button onClick={recorder.start}>● Start recording</button>}
        {recorder.status === "recording" && (
          <button className="stop-btn" onClick={recorder.stop}>
            Stop
          </button>
        )}
        {recorder.status === "recorded" && recorder.audioURL && (
          <div className="recorded-preview">
            <audio src={recorder.audioURL} controls />
            <button onClick={finishPracticing}>Done</button>
          </div>
        )}
      </div>
    );
  }

  if (browsingCategory) {
    const category = practiceDecks.categories.find((c) => c.name === browsingCategory);
    const deckWords = new Set(deck.map((d) => d.text.toLowerCase()));
    return (
      <div className="app-shell">
        <button className="back-btn" onClick={() => setBrowsingCategory(null)}>
          ← Back to categories
        </button>
        <h2>{category.name}</h2>
        <p className="exercise-sub">Tap a word to add it to your custom deck.</p>

        <div className="deck-bank-grid">
          {category.words.map((w) => {
            const already = deckWords.has(w.toLowerCase());
            return (
              <button
                key={w}
                className={`deck-bank-word${already ? " deck-bank-word-added" : ""}`}
                onClick={() => !already && handleAddFromBank(w)}
                disabled={already}
              >
                {w}
                {already ? " ✓" : ""}
              </button>
            );
          })}
        </div>

        {category.sentences.length > 0 && (
          <>
            <p className="exercise-sub" style={{ marginTop: 20 }}>
              Sentences
            </p>
            <div className="deck-bank-sentences">
              {category.sentences.map((s) => {
                const already = deckWords.has(s.toLowerCase());
                return (
                  <button
                    key={s}
                    className={`deck-bank-sentence${already ? " deck-bank-word-added" : ""}`}
                    onClick={() => !already && handleAddFromBank(s)}
                    disabled={already}
                  >
                    {s}
                    {already ? " ✓" : ""}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Custom Practice Deck</h2>
      <p className="exercise-sub">
        Add everyday words, family names, or school vocabulary this patient struggles with —
        type your own, or browse the curated word bank below.
      </p>

      <form className="deck-add-form" onSubmit={handleAdd}>
        <input
          className="deck-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. grandma, spaghetti, soccer"
        />
        <button type="submit" className="deck-add-btn">
          Add
        </button>
      </form>

      <p className="exercise-sub" style={{ marginTop: 16 }}>
        Browse the word bank ({practiceDecks.categories.reduce((n, c) => n + c.words.length, 0)}{" "}
        words, {practiceDecks.categories.reduce((n, c) => n + c.sentences.length, 0)} sentences)
      </p>
      <div className="deck-category-grid">
        {practiceDecks.categories.map((c) => (
          <button
            key={c.name}
            className="deck-category-btn"
            onClick={() => setBrowsingCategory(c.name)}
          >
            {c.name}
            <span className="deck-category-count">
              {c.words.length + c.sentences.length} items
            </span>
          </button>
        ))}
      </div>

      {deck.length === 0 ? (
        <p className="exercise-sub" style={{ marginTop: 20 }}>
          No custom words yet — add your first one above.
        </p>
      ) : (
        <div className="deck-list">
          {deck.map((entry) => (
            <div key={entry.id} className="deck-item">
              <button className="deck-word-btn" onClick={() => startPracticing(entry)}>
                {entry.text}
              </button>
              <button className="deck-remove-btn" onClick={() => handleRemove(entry.id)}>
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
