import ItemCycleStep from "../session/ItemCycleStep";
import Illustration from "../../components/Illustration";

// Real onomatopoeia words - genuine content, not filler. Reuses the exact
// same ItemCycleStep pipeline as Words/Sounds/Sentences (real ASR via
// api.analyzeRecording, auto-record, real accuracy, saved to session
// history and the spaced-repetition scheduler) - "Animal Voices" is a
// themed word list and presentation, not a different (and unproven)
// recording/scoring mechanism.
const ANIMAL_WORDS = ["moo", "meow", "roar", "quack", "woof", "oink"];

/**
 * "Excellent for younger CLP patients" (redesign doc, New Therapy Games).
 * Standalone game (reachable from Practice), not one of the 5 guided-
 * session steps - so this owns its own app-shell + back button rather
 * than being embedded like AvatarGame's warm-up mode.
 */
export default function AnimalVoices({ onBack }) {
  return (
    <div className="app-shell">
      <button className="back-btn" onClick={onBack}>
        ← Back to Practice
      </button>
      <div className="step-instruction-card" style={{ marginBottom: 4 }}>
        <Illustration name="animals" zone={null} accentColor="var(--svara-peach)" accentSoft="var(--svara-peach-soft)" size={36} />
        <div>
          <p className="step-instruction-title">Animal Voices</p>
          <p className="step-instruction-body">
            Make each animal's sound as clearly as you can - great for warming up the voice in a
            playful way.
          </p>
        </div>
      </div>
      <ItemCycleStep items={ANIMAL_WORDS} exerciseLabel="Animal Voices" title="Animal Voices" zone="words" onComplete={onBack} />
    </div>
  );
}
