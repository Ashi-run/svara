import ItemCycleStep from "./ItemCycleStep";
import sentences from "../../mock/sentences.json";

const items = sentences.filter((s) => s.category !== "single-word").slice(0, 1).map((s) => s.text);

export default function SentenceStep({ onComplete }) {
  return <ItemCycleStep items={items.length ? items : ["Practice makes progress."]} exerciseLabel="Sentence Practice" title="Sentence" onComplete={onComplete} />;
}
