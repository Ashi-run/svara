import { useEffect, useState } from "react";
import ItemCycleStep from "./ItemCycleStep";
import { pickSessionItems } from "../../lib/scheduler";
import practiceDecks from "../../data/practiceDecks.json";

// Previously always "Daily Conversation"'s first 3 words, every single
// day, regardless of how the patient actually did - the literal "repeats
// the same words daily" bug. Pooling every word across every category and
// letting lib/scheduler.js pick is the actual fix: new words show up
// first, mastered ones (100% -> due again in a week) stay out of the way,
// and anything scored below 70% comes back today per the doc's table.
//
// fastModel=true on ItemCycleStep below: "Guided Session: Normal Whisper
// (fast)" model routing (see backend model.py/main.py) - only takes effect
// if the server was started with ENABLE_MODEL_ROUTING, otherwise identical
// to before.
const WORD_POOL = [...new Set(practiceDecks.categories.flatMap((c) => c.words))];
const FALLBACK_ITEMS = practiceDecks.categories[0].words.slice(0, 3);

export default function WordStep({ onComplete }) {
  const [items, setItems] = useState(FALLBACK_ITEMS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    pickSessionItems(WORD_POOL, 3)
      .then((picked) => {
        if (picked.length > 0) setItems(picked);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  if (!ready) return null;

  return (
    <ItemCycleStep items={items} exerciseLabel="Word Practice" title="Words" zone="words" onComplete={onComplete} fastModel />
  );
}
