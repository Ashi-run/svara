import { useState } from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  ClipboardList,
  FileText,
  Timer,
  Target,
  Video,
  Smile,
  Shuffle,
  Zap,
} from "lucide-react";
import PhonemeReview from "./exercises/PhonemeReview";
import MPTTimer from "./exercises/MPTTimer";
import PhonemeFocusPractice from "./exercises/PhonemeFocusPractice";
import HypernasalityMeter from "./exercises/HypernasalityMeter";
import AvatarGame from "./exercises/AvatarGame";
import DeckBuilder from "./exercises/DeckBuilder";
import QuickPracticePacks from "./QuickPracticePacks";
import SpeechMirror from "./exercises/SpeechMirror";
import ReportExport from "./exercises/ReportExport";
import MinimalPairTrainer from "./exercises/MinimalPairTrainer";
import SpeedChallenge from "./exercises/SpeedChallenge";
import VoiceReconstruction from "./exercises/VoiceReconstruction";
import StreakWidget from "../components/StreakWidget";
import SelfEvalWidget from "../components/SelfEvalWidget";

// Per the product redesign pass: technical/diagnostic tools (Phoneme Error
// Breakdown, Hypernasality) are no longer surfaced as patient-facing tiles
// here - they're still registered in EXERCISE_COMPONENTS below (so
// ClinicianView's direct links still resolve them via /practice/:id), just
// not something a patient browsing Practice will stumble into.
const GROUPS = [
  {
    name: "Featured",
    items: [
      {
        id: "recording-analysis",
        title: "Recording Analysis",
        description: "See how the app understood your last recording.",
        icon: Sparkles,
        accent: "qa-teal",
      },
      {
        id: "quick-packs",
        title: "Quick Practice Packs",
        description: "Tap a category and start practicing immediately.",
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
      {
        id: "minimal-pairs",
        title: "Minimal Pair Trainer",
        description: "Practice sound pairs CLP speech often blurs, like pig/big.",
        icon: Shuffle,
        accent: "qa-purple",
      },
      {
        id: "speed-challenge",
        title: "Speed Challenge",
        description: "Say 5 words correctly before the timer runs out.",
        icon: Zap,
        accent: "qa-coral",
      },
    ],
  },
];

const EXERCISE_COMPONENTS = {
  "phoneme-review": PhonemeReview,
  "mpt-timer": MPTTimer,
  "phoneme-focus": PhonemeFocusPractice,
  hypernasality: HypernasalityMeter,
  "recording-analysis": VoiceReconstruction,
  "avatar-game": AvatarGame,
  "deck-builder": DeckBuilder,
  "quick-packs": QuickPracticePacks,
  "speech-mirror": SpeechMirror,
  "report-export": ReportExport,
  "minimal-pairs": MinimalPairTrainer,
  "speed-challenge": SpeedChallenge,
};

export default function PracticeHub({ activeExercise: activeExerciseProp, onExerciseChange }) {
  const [localActive, setLocalActive] = useState(null);
  const isControlled = onExerciseChange !== undefined;
  const activeExercise = isControlled ? activeExerciseProp : localActive;
  const setActiveExercise = isControlled ? onExerciseChange : setLocalActive;

  if (activeExercise) {
    const ActiveComponent = EXERCISE_COMPONENTS[activeExercise];
    if (ActiveComponent) {
      // Quick Practice Packs gets one extra prop: a secondary link into the
      // legacy custom-word-list flow (DeckBuilder), which otherwise has no
      // button anywhere pointing at it since Batch 1 - kept as the
      // optional, non-primary path the original spec asked for, not dead
      // code with no way in.
      const extraProps =
        activeExercise === "quick-packs" ? { onOpenCustomDeck: () => setActiveExercise("deck-builder") } : {};
      return <ActiveComponent onBack={() => setActiveExercise(null)} {...extraProps} />;
    }
  }

  return (
    <div className="app-shell">
      <header>
        <h1>More Practice Tools</h1>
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
