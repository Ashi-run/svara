import { useEffect, useState } from "react";
import ItemCycleStep from "./ItemCycleStep";
import { pickSessionItems } from "../../lib/scheduler";
import sentences from "../../mock/sentences.json";

/**
 * Redesign spec: "give progressively harder ones... each builds
 * naturally" (Pig -> Big Pig -> The big pig plays. -> ...). Rather than
 * fabricating a word->phrase->sentence chain with a template, this pairs
 * up real single-word/phrase/sentence entries that already share the same
 * targetPhoneme in mock/sentences.json - a genuine progression in
 * difficulty (1 word, 2-3 words, full sentence) that's still honestly
 * about the same sound, not invented grammar.
 *
 * Previously this always built the exact same one triad (the first
 * complete phoneme group, computed once at module load) - "the guided
 * session repeats mastered words" bug applied here too. glottal-stop alone
 * has 4 real single-words, 3 phrases, and 3 sentences, which pair into 3
 * distinct real progressions; this now runs all of them through
 * lib/scheduler.js the same way Words/Sounds do, so which one appears
 * today depends on what's actually due, not array order.
 */
function buildAllProgressions() {
  const byPhoneme = {};
  for (const s of sentences) {
    const bucket = (byPhoneme[s.targetPhoneme] ||= { word: [], phrase: [], sentence: [] });
    if (s.category === "single-word") bucket.word.push(s.text);
    else if (s.category === "phrase") bucket.phrase.push(s.text);
    else if (s.category === "sentence") bucket.sentence.push(s.text);
  }

  const progressions = [];
  for (const { word, phrase, sentence } of Object.values(byPhoneme)) {
    const n = Math.min(word.length, phrase.length, sentence.length);
    for (let i = 0; i < n; i++) {
      progressions.push([word[i], phrase[i], sentence[i]]);
    }
  }
  if (progressions.length === 0) {
    const fallback = sentences.filter((s) => s.category !== "single-word").slice(0, 1).map((s) => s.text);
    return [fallback.length ? fallback : ["Practice makes progress."]];
  }
  return progressions;
}

const PROGRESSIONS = buildAllProgressions();

export default function SentenceStep({ onComplete }) {
  const [items, setItems] = useState(PROGRESSIONS[0]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Each progression is keyed by its own opening word. Nothing calls
    // recordAttempt() on these synthetic keys (the real per-item scores
    // are recorded for the actual word/phrase/sentence inside
    // ItemCycleStep, not for "which progression"), so pickSessionItems
    // always finds them all "unseen" and picks randomly among them - which
    // is exactly what's wanted here: real day-to-day rotation instead of
    // always the same fixed progression, without pretending there's a
    // meaningful mastery score for "progression #2" as a concept.
    const keys = PROGRESSIONS.map((p) => `progression:${p[0]}`);
    pickSessionItems(keys, 1)
      .then(([chosenKey]) => {
        const chosenIndex = keys.indexOf(chosenKey);
        setItems(PROGRESSIONS[chosenIndex >= 0 ? chosenIndex : 0]);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  if (!ready) return null;

  return (
    <ItemCycleStep
      items={items}
      exerciseLabel="Sentence Practice"
      title="Sentence"
      zone="sentences"
      onComplete={onComplete}
      fastModel
    />
  );
}
