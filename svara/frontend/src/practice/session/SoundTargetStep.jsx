import { useEffect, useState } from "react";
import ItemCycleStep from "./ItemCycleStep";
import { pickSessionItems } from "../../lib/scheduler";
import practiceDecks from "../../data/practiceDecks.json";

// Bilabials + Alveolars are the two "sound target" categories the redesign
// doc treats as core articulation drills (lip-closure / tongue-tip
// sounds) - pooled together so the scheduler has real variety to rotate
// through, same as Words does with the full deck.
const SOUND_POOL = [
  ...new Set(
    practiceDecks.categories
      .filter((c) => c.name === "Bilabials" || c.name === "Alveolars")
      .flatMap((c) => c.words)
  ),
];
const fallbackCategory = practiceDecks.categories.find((c) => c.name === "Bilabials") || practiceDecks.categories[0];
const FALLBACK_ITEMS = fallbackCategory.words.slice(0, 3);

/**
 * Now backed by the same lib/scheduler.js spaced-repetition pool as
 * WordStep/SentenceStep, instead of its own separate "5+ attempts unlocks
 * a recommendation" logic - one consistent adaptive rule across all three
 * item-cycling steps rather than three different behaviors.
 */
export default function SoundTargetStep({ onComplete }) {
  const [items, setItems] = useState(FALLBACK_ITEMS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    pickSessionItems(SOUND_POOL, 3)
      .then((picked) => {
        if (picked.length > 0) setItems(picked);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  if (!ready) return null;

  return (
    <ItemCycleStep items={items} exerciseLabel="Target Sounds" title="Target sounds" zone="sounds" onComplete={onComplete} fastModel />
  );
}
