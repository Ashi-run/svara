import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Sparkles, ChevronRight, Play } from "lucide-react";
import { getPracticeLibraryCategories, getSessionItems } from "../lib/practiceLibraryData";
import { computeCategoryProgress } from "../lib/categoryProgress";
import { getAllSessionHistory } from "../lib/db";
import { getRecommendations } from "../lib/recommendedWords";
import Illustration from "../components/Illustration";
import ItemCycleStep from "./session/ItemCycleStep";

const DIFFICULTY_ORDER = { Beginner: 0, Intermediate: 1, Advanced: 2 };

/**
 * Merges the two duplicate "browse a category, start practicing" entry
 * points (QuickPracticePacks.jsx + PhonemeFocusPractice.jsx - see the
 * redesign doc's "Merge Duplicate Features" section) into one Practice
 * Library: a single grid of categories, each with an illustration,
 * difficulty, and real progress, that starts practicing on one tap.
 *
 * Both source files' data are kept - see lib/practiceLibraryData.js - so
 * nothing that used to be reachable becomes dead data, it's just one
 * screen instead of two now.
 */
export default function PracticeLibrary({ onBack, onOpenCustomDeck }) {
  const categories = useState(() =>
    getPracticeLibraryCategories().sort(
      (a, b) => (DIFFICULTY_ORDER[a.difficulty] ?? 1) - (DIFFICULTY_ORDER[b.difficulty] ?? 1)
    )
  )[0];
  const [history, setHistory] = useState([]);
  const [recommended, setRecommended] = useState(null);
  const [selected, setSelected] = useState(null);

  const refreshHistory = () => {
    getAllSessionHistory()
      .then((rows) => {
        setHistory(rows);
        const { hasEnoughData, words } = getRecommendations(rows);
        setRecommended(hasEnoughData && words.length > 0 ? words.map((w) => w.word) : null);
      })
      .catch(() => {});
  };

  useEffect(refreshHistory, []);

  if (selected) {
    const items = selected.__recommended ? selected.words : getSessionItems(selected);
    return (
      <div className="app-shell" style={{ "--zone-color": selected.accent.color, "--zone-color-soft": selected.accent.soft }}>
        <button className="back-btn" onClick={() => setSelected(null)}>
          ← Back to Library
        </button>
        <ItemCycleStep
          items={items}
          exerciseLabel={selected.name}
          title={selected.name}
          zone={null}
          onComplete={() => {
            setSelected(null);
            refreshHistory();
          }}
        />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <h2>Practice Library</h2>
      <p className="exercise-sub">Tap a category to start practicing right away - no setup first.</p>

      {recommended && (
        <motion.button
          className="library-daily-pick"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() =>
            setSelected({
              __recommended: true,
              name: "Recommended for you",
              accent: { color: "#4fae8e", soft: "var(--svara-mint-soft)" },
              words: recommended,
            })
          }
        >
          <span className="library-daily-pick-icon">
            <Sparkles className="w-4 h-4" />
          </span>
          <span style={{ flex: 1, textAlign: "left" }}>
            <span className="library-daily-pick-eyebrow">Daily pick · Recommended for you</span>
            <span className="library-daily-pick-title">{recommended.slice(0, 3).join(", ")}</span>
            <span className="library-daily-pick-sub">Based on your recent scores</span>
          </span>
          <span className="library-daily-pick-cta">
            <Play className="w-3.5 h-3.5" /> Start
          </span>
        </motion.button>
      )}

      <div className="library-grid">
        {categories.map((cat, i) => {
          const progress = computeCategoryProgress(history, cat);
          const pct = progress.totalCount ? Math.round((progress.practicedCount / progress.totalCount) * 100) : 0;
          return (
            <motion.button
              key={cat.id}
              className="library-card"
              onClick={() => setSelected(cat)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03, duration: 0.3, ease: "easeOut" }}
            >
              <div className="library-card-thumb">
                <Illustration name={cat.illustration} accentColor={cat.accent.color} accentSoft={cat.accent.soft} size={112} />
                <span className="library-card-difficulty">{cat.difficulty}</span>
              </div>
              <p className="library-card-title">{cat.name}</p>
              <p className="library-card-desc">{cat.description}</p>
              <div className="library-card-footer">
                {progress.practicedCount > 0 ? (
                  <>
                    <div className="library-card-progress-track">
                      <div
                        className="library-card-progress-fill"
                        style={{ width: `${pct}%`, background: cat.accent.color }}
                      />
                    </div>
                    <span className="library-card-progress-label">
                      {progress.practicedCount}/{progress.totalCount}
                      {progress.avgAccuracy !== null ? ` · ${progress.avgAccuracy}%` : ""}
                    </span>
                  </>
                ) : (
                  <span className="library-card-progress-label">{cat.totalCount} items · Not started</span>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>

      {onOpenCustomDeck && (
        <button className="library-custom-link" onClick={onOpenCustomDeck}>
          + Build your own word list instead <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
