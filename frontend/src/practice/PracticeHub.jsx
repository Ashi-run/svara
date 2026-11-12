import { useState } from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  Library,
  FileText,
  Timer,
  Video,
  Shuffle,
  Zap,
  Wind,
  Circle,
  Rocket,
  PawPrint,
  PlayCircle,
  Gem,
  Volume2,
  Mic,
} from "lucide-react";
import PhonemeReview from "./exercises/PhonemeReview";
import MPTTimer from "./exercises/MPTTimer";
import HypernasalityMeter from "./exercises/HypernasalityMeter";
import AvatarGame from "./exercises/AvatarGame";
import DeckBuilder from "./exercises/DeckBuilder";
import PracticeLibrary from "./PracticeLibrary";
import SpeechMirror from "./exercises/SpeechMirror";
import ReportExport from "./exercises/ReportExport";
import MinimalPairTrainer from "./exercises/MinimalPairTrainer";
import SpeedChallenge from "./exercises/SpeedChallenge";
import BubblePop from "./exercises/BubblePop";
import RocketLaunch from "./exercises/RocketLaunch";
import AnimalVoices from "./exercises/AnimalVoices";
import TreasureHunt from "./exercises/TreasureHunt";
import VoiceReconstruction from "./exercises/VoiceReconstruction";
import VoiceEnrollment from "./exercises/VoiceEnrollment";
import StreakWidget from "../components/StreakWidget";

// Per the product redesign pass: technical/diagnostic tools (Phoneme Error
// Breakdown, Hypernasality) are no longer surfaced as patient-facing tiles
// here - they're still registered in EXERCISE_COMPONENTS below (so
// ClinicianView's direct links still resolve them via /practice/:id), just
// not something a patient browsing Practice will stumble into.
//
// "Quick Practice Packs" and "Target Phoneme Focus" used to be two
// separate tiles here that did almost the same thing (pick a category,
// start practicing). They're merged into one "Practice Library" tile -
// see PracticeLibrary.jsx / lib/practiceLibraryData.js - so patients don't
// have to guess which of two near-identical tiles has the category they want.
//
// Regrouped into Featured / Therapy / Games per the redesign doc. Of the
// six requested new games, four are built and real (Bubble Pop, Rocket
// Launch, Animal Voices, Treasure Hunt - each backed by real ASR or real
// mic-volume data, same as every other exercise). Monster Mouth and Sound
// Detective are NOT included here - Monster Mouth would need real-time
// face-landmark tracking this project has no model for, and Sound
// Detective's "listen to a word" step needs real recorded audio prompts
// this project doesn't have assets for. Shipping a tile for a game that
// doesn't actually work would be a fake feature, which this whole
// redesign is explicitly trying to remove. Better four real games than
// six hollow tiles.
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
        id: "voice-reconstruction",
        title: "Voice Reconstruction",
        description: "Hear a corrected sentence spoken in your saved voice.",
        icon: Volume2,
        accent: "qa-coral",
      },
      {
        id: "voice-enrollment",
        title: "Enroll My Voice",
        description: "Read four sentences to create your private voice reference.",
        icon: Mic,
        accent: "qa-amber",
      },
      {
        id: "speech-mirror",
        title: "Speech Mirror",
        description: "Watch lip/jaw placement while practicing.",
        icon: Video,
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
    name: "Therapy",
    items: [
      {
        id: "guided-session",
        title: "Guided Session",
        description: "Today's full Warm-up → Sounds → Words → Sentences flow.",
        icon: PlayCircle,
        accent: "qa-teal",
      },
      {
        id: "avatar-game",
        title: "Breath Training",
        description: "A steady-breath balloon exercise.",
        icon: Wind,
        accent: "qa-amber",
      },
      {
        id: "mpt-timer",
        title: "Sustained Vowel Timer",
        description: "Measure max phonation time.",
        icon: Timer,
        accent: "qa-blue",
      },
      {
        id: "practice-library",
        title: "Sound & Sentence Practice",
        description: "Bilabials, sounds, food, family & more - tap a category to start.",
        icon: Library,
        accent: "qa-purple",
      },
    ],
  },
  {
    name: "Games",
    items: [
      {
        id: "bubble-pop",
        title: "Bubble Pop",
        description: "Say each sound to pop its bubble - real ASR scoring.",
        icon: Circle,
        accent: "qa-blue",
      },
      {
        id: "rocket-launch",
        title: "Rocket Launch",
        description: "Sustain a loud, steady tone to launch the rocket.",
        icon: Rocket,
        accent: "qa-coral",
      },
      {
        id: "animal-voices",
        title: "Animal Voices",
        description: "Make each animal's sound - great for younger patients.",
        icon: PawPrint,
        accent: "qa-amber",
      },
      {
        id: "treasure-hunt",
        title: "Treasure Hunt",
        description: "Say each word correctly to dig up a piece of treasure.",
        icon: Gem,
        accent: "qa-blue",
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
  hypernasality: HypernasalityMeter,
  "recording-analysis": VoiceReconstruction,
  "voice-reconstruction": VoiceReconstruction,
  "voice-enrollment": VoiceEnrollment,
  "avatar-game": AvatarGame,
  "deck-builder": DeckBuilder,
  "practice-library": PracticeLibrary,
  // Aliases so any old deep link to the two screens this replaced still
  // resolves to the merged one instead of 404-ing.
  "quick-packs": PracticeLibrary,
  "phoneme-focus": PracticeLibrary,
  "speech-mirror": SpeechMirror,
  "report-export": ReportExport,
  "minimal-pairs": MinimalPairTrainer,
  "speed-challenge": SpeedChallenge,
  "bubble-pop": BubblePop,
  "rocket-launch": RocketLaunch,
  "animal-voices": AnimalVoices,
  "treasure-hunt": TreasureHunt,
};

export default function PracticeHub({ activeExercise: activeExerciseProp, onExerciseChange, navigate }) {
  const [localActive, setLocalActive] = useState(null);
  const isControlled = onExerciseChange !== undefined;
  const activeExercise = isControlled ? activeExerciseProp : localActive;
  const setActiveExercise = isControlled ? onExerciseChange : setLocalActive;

  // "Guided Session" isn't a tile in EXERCISE_COMPONENTS - it's the main
  // /practice flow (DailySessionRunner) this whole hub is the "More tools"
  // escape hatch from. Route straight there instead of trying to render a
  // second copy of it here.
  const handleSelect = (id) => {
    if (id === "guided-session") {
      navigate?.("/practice");
      return;
    }
    setActiveExercise(id);
  };

  if (activeExercise) {
    const ActiveComponent = EXERCISE_COMPONENTS[activeExercise];
    if (ActiveComponent) {
      // Practice Library gets one extra prop: a secondary link into the
      // legacy custom-word-list flow (DeckBuilder), which otherwise has no
      // button anywhere pointing at it since Batch 1 - kept as the
      // optional, non-primary path the original spec asked for, not dead
      // code with no way in.
      const extraProps = ActiveComponent === PracticeLibrary ? { onOpenCustomDeck: () => setActiveExercise("deck-builder") } : {};
      return <ActiveComponent onBack={() => setActiveExercise(null)} navigate={navigate} {...extraProps} />;
    }
  }

  return (
    <div className="app-shell">
      <header>
        <h1>More Practice Tools</h1>
      </header>
      <StreakWidget />
      {/* SelfEvalWidget (permanent voice-fatigue card) removed from here -
          "Daily Mood Check (Move it)": it now shows as a bottom sheet on
          app open and right after a session (see Home.jsx / 
          SessionSummaryStep.jsx + components/MoodCheckSheet.jsx), backed
          by the same lib/selfEval.js store the SLP PDF report reads, so
          there's exactly one mood-tracking feature, not two. */}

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
                  onClick={() => handleSelect(ex.id)}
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
