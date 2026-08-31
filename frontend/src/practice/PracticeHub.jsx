import { useState } from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  Activity,
  ClipboardList,
  FileText,
  Timer,
  Target,
  Gauge,
  Video,
  Smile,
} from "lucide-react";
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
        description: "Color-coded breakdown of sounds needing work.",
        icon: Sparkles,
        accent: "qa-teal",
      },
      {
        id: "waveform-compare",
        title: "Waveform Comparison",
        description: "Overlay your attempt against a reference recording.",
        icon: Activity,
        accent: "qa-coral",
      },
      {
        id: "deck-builder",
        title: "Custom Practice Deck",
        description: "Add and practice your own words.",
        icon: ClipboardList,
        accent: "qa-purple",
      },
      {
        id: "report-export",
        title: "SLP Progress Report",
        description: "One-tap PDF export for your speech-language pathologist.",
        icon: FileText,
        accent: "qa-amber",
      },
    ],
  },
  {
    name: "Daily Exercises",
    items: [
      {
        id: "mpt-timer",
        title: "Sustained Vowel Timer",
        description: "Measure max phonation time.",
        icon: Timer,
        accent: "qa-blue",
      },
      {
        id: "phoneme-focus",
        title: "Target Phoneme Focus",
        description: "Sentences filtered to one error pattern.",
        icon: Target,
        accent: "qa-coral",
      },
      {
        id: "hypernasality",
        title: "Hypernasality Indicator",
        description: "Live estimated nasal resonance meter (not diagnostic).",
        icon: Gauge,
        accent: "qa-teal",
      },
      {
        id: "speech-mirror",
        title: "Speech Mirror",
        description: "Watch lip/jaw placement while practicing.",
        icon: Video,
        accent: "qa-purple",
      },
    ],
  },
  {
    name: "Fun Practice",
    items: [
      {
        id: "avatar-game",
        title: "Voice Balloon (kids)",
        description: "A playful breath-support game.",
        icon: Smile,
        accent: "qa-amber",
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

export default function PracticeHub({ activeExercise: activeExerciseProp, onExerciseChange }) {
  const [localActive, setLocalActive] = useState(null);
  const isControlled = onExerciseChange !== undefined;
  const activeExercise = isControlled ? activeExerciseProp : localActive;
  const setActiveExercise = isControlled ? onExerciseChange : setLocalActive;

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
          <div className="exercise-icon-grid">
            {group.items.map((ex, i) => {
              const Icon = ex.icon;
              return (
                <motion.button
                  key={ex.id}
                  className="exercise-icon-card"
                  onClick={() => setActiveExercise(ex.id)}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: (gi * group.items.length + i) * 0.03, duration: 0.3, ease: "easeOut" }}
                >
                  <span className={`exercise-icon-badge ${ex.accent}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="exercise-icon-title">{ex.title}</span>
                  <span className="exercise-icon-desc">{ex.description}</span>
                </motion.button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
