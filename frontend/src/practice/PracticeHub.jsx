import { useState } from "react";
import { motion } from "framer-motion";
import PhonemeReview from "./exercises/PhonemeReview";
import MPTTimer from "./exercises/MPTTimer";
import PhonemeFocusPractice from "./exercises/PhonemeFocusPractice";
import WaveformCompare from "./exercises/WaveformCompare";
import HypernasalityMeter from "./exercises/HypernasalityMeter";
import AvatarGame from "./exercises/AvatarGame";
import DeckBuilder from "./exercises/DeckBuilder";
import SpeechMirror from "./exercises/SpeechMirror";
import ReportExport from "./exercises/ReportExport";
import StreakWidget from "../components/StreakWidget";
import SelfEvalWidget from "../components/SelfEvalWidget";

// Voice Reconstruction moved to its own primary route (/reconstruct) - not
// listed here, see App.jsx and pages/Home.jsx.
const GROUPS = [
  {
    name: "Featured",
    items: [
      {
        id: "phoneme-review",
        title: "Phoneme Error Breakdown",
        description: "Record a sentence and see a color-coded breakdown of sounds needing work.",
      },
      {
        id: "waveform-compare",
        title: "Waveform Comparison",
        description: "Overlay your attempt against a reference recording to see timing/intensity gaps.",
      },
      {
        id: "deck-builder",
        title: "Custom Practice Deck",
        description: "Add and practice your own words — family names, school vocabulary, etc.",
      },
      {
        id: "report-export",
        title: "SLP Progress Report",
        description: "One-tap PDF export to share progress with your speech-language pathologist.",
      },
    ],
  },
  {
    name: "Daily Exercises",
    items: [
      {
        id: "mpt-timer",
        title: "Sustained Vowel Timer",
        description: "Measure how long you can hold a vowel sound (max phonation time).",
      },
      {
        id: "phoneme-focus",
        title: "Target Phoneme Focus",
        description: "Practice sentences filtered to one specific compensatory error pattern.",
      },
      {
        id: "hypernasality",
        title: "Hypernasality Indicator",
        description: "Live estimated meter for nasal resonance during speech (not diagnostic).",
      },
      {
        id: "speech-mirror",
        title: "Speech Mirror",
        description: "Front-camera viewfinder to watch lip/jaw placement while practicing.",
      },
    ],
  },
  {
    name: "Fun Practice",
    items: [
      {
        id: "avatar-game",
        title: "Voice Balloon (kids)",
        description: "Inflate a balloon with steady voice — a playful breath-support game.",
      },
    ],
  },
];

const EXERCISE_COMPONENTS = {
  "phoneme-review": PhonemeReview,
  "mpt-timer": MPTTimer,
  "phoneme-focus": PhonemeFocusPractice,
  "waveform-compare": WaveformCompare,
  hypernasality: HypernasalityMeter,
  "avatar-game": AvatarGame,
  "deck-builder": DeckBuilder,
  "speech-mirror": SpeechMirror,
  "report-export": ReportExport,
};

export default function PracticeHub() {
  const [activeExercise, setActiveExercise] = useState(null);

  if (activeExercise) {
    const ActiveComponent = EXERCISE_COMPONENTS[activeExercise];
    if (ActiveComponent) {
      return <ActiveComponent onBack={() => setActiveExercise(null)} />;
    }
  }

  return (
    <div className="app-shell">
      <header>
        <h1>Practice</h1>
      </header>
      <StreakWidget />
      <SelfEvalWidget />

      {GROUPS.map((group, gi) => (
        <div key={group.name} className="exercise-group">
          <h2 className="exercise-group-title">{group.name}</h2>
          <div className="exercise-list">
            {group.items.map((ex, i) => (
              <motion.button
                key={ex.id}
                className="exercise-card"
                onClick={() => setActiveExercise(ex.id)}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: (gi * group.items.length + i) * 0.03, duration: 0.3, ease: "easeOut" }}
              >
                <span className="exercise-title">{ex.title}</span>
                <span className="exercise-desc">{ex.description}</span>
              </motion.button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
