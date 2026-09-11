import { useEffect, useState } from "react";
import ItemCycleStep from "./ItemCycleStep";
import { getAllSessionHistory } from "../../lib/db";
import { getRecommendations } from "../../lib/recommendedWords";
import practiceDecks from "../../data/practiceDecks.json";

const fallbackCategory =
  practiceDecks.categories.find((c) => c.name === "Bilabials") || practiceDecks.categories[0];
const fallbackItems = fallbackCategory.words.slice(0, 3);

/**
 * Batch 7: now backed by lib/recommendedWords.js's real ranking instead of
 * a static list. With fewer than 5 scored attempts in history,
 * getRecommendations() returns hasEnoughData: false on purpose - so a
 * brand-new patient sees the same honest Bilabials starter set as before,
 * not a meaningless "recommendation" built on 1 data point.
 */
export default function SoundTargetStep({ onComplete }) {
  const [items, setItems] = useState(fallbackItems);
  const [title, setTitle] = useState(`Target sounds: ${fallbackCategory.name}`);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    getAllSessionHistory()
      .then((rows) => {
        const { hasEnoughData, words } = getRecommendations(rows);
        if (hasEnoughData && words.length > 0) {
          setItems(words.slice(0, 3).map((w) => w.word));
          setTitle("Target sounds: words to revisit");
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  if (!ready) return null;

  return (
    <ItemCycleStep
      items={items}
      exerciseLabel="Target Sounds"
      title={title}
      zone="sounds"
      onComplete={onComplete}
    />
  );
}
