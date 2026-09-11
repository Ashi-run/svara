import ItemCycleStep from "./ItemCycleStep";
import sentences from "../../mock/sentences.json";

/**
 * Redesign spec: "give progressively harder ones... each builds
 * naturally" (Pig -> Big Pig -> The big pig plays. -> ...). Rather than
 * fabricating a word->phrase->sentence chain with a template, this picks a
 * real word/phrase/sentence trio that already shares the same
 * targetPhoneme in mock/sentences.json - a genuine progression in
 * difficulty (1 word, 2-3 words, full sentence) that's still honestly
 * about the same sound, not invented grammar.
 */
function buildProgression() {
  const byPhoneme = {};
  for (const s of sentences) {
    (byPhoneme[s.targetPhoneme] ||= { word: null, phrase: null, sentence: null });
    if (s.category === "single-word" && !byPhoneme[s.targetPhoneme].word) byPhoneme[s.targetPhoneme].word = s.text;
    if (s.category === "phrase" && !byPhoneme[s.targetPhoneme].phrase) byPhoneme[s.targetPhoneme].phrase = s.text;
    if (s.category === "sentence" && !byPhoneme[s.targetPhoneme].sentence) byPhoneme[s.targetPhoneme].sentence = s.text;
  }
  const complete = Object.values(byPhoneme).find((g) => g.word && g.phrase && g.sentence);
  if (complete) return [complete.word, complete.phrase, complete.sentence];

  const fallback = sentences.filter((s) => s.category !== "single-word").slice(0, 1).map((s) => s.text);
  return fallback.length ? fallback : ["Practice makes progress."];
}

const items = buildProgression();

export default function SentenceStep({ onComplete }) {
  return (
    <ItemCycleStep
      items={items}
      exerciseLabel="Sentence Practice"
      title="Sentence"
      zone="sentences"
      onComplete={onComplete}
    />
  );
}
