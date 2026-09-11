import ItemCycleStep from "./ItemCycleStep";
import practiceDecks from "../../data/practiceDecks.json";

const category =
  practiceDecks.categories.find((c) => c.name === "Daily Conversation") || practiceDecks.categories[0];
const items = category.words.slice(0, 3);

export default function WordStep({ onComplete }) {
  return (
    <ItemCycleStep items={items} exerciseLabel="Word Practice" title="Words" zone="words" onComplete={onComplete} />
  );
}
