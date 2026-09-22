import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Sparkles,
  Flame,
  Star,
  Clock,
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
import Illustration from "../components/Illustration";
import { getStreakState } from "../lib/streaks";
import { getResumeState } from "../lib/sessionResume";
import { getTipOfTheDay } from "../lib/proTips";

// Per the Visily "Practice Library" reference: a search bar, filter chips
// by tag, and a 2-up card grid (colored tag + illustration + title + one
// line + duration) instead of the old flat icon-list. Tools stay distinct
// (Quick Practice Packs and Target Phoneme Focus are NOT merged into one
// card) - the reference mockup shows them as separate tiles, which
// supersedes the earlier text-brief instruction to combine them.
const TOOLS = [
  {
    id: "recording-analysis",
    title: "Recording Analysis",
    description: "See how the app understood your last recording.",
    tag: "Feedback",
    zone: "sounds",
    illustration: "mirror",
    duration: "2-5 mins",
  },
  {
    id: "quick-packs",
    title: "Quick Practice Packs",
    description: "Tap a category and start practicing immediately.",
    tag: "Guided",
    zone: "words",
    illustration: "rocket",
    duration: "8 mins",
  },
  {
    id: "phoneme-focus",
    title: "Target Phoneme Focus",
    description: "Sentences filtered to one error pattern.",
    tag: "Accuracy",
    zone: "sentences",
    illustration: "detective",
    duration: "10 mins",
  },
  {
    id: "mpt-timer",
    title: "Sustained Vowel Timer",
    description: "Measure max phonation time.",
    tag: "Vocal",
    zone: "warmup",
    illustration: "breathing",
    duration: "3 mins",
  },
  {
    id: "speech-mirror",
    title: "Speech Mirror",
    description: "Watch lip/jaw placement while practicing.",
    tag: "Visual",
    zone: "sky",
    illustration: "lips",
    duration: "Continuous",
  },
  {
    id: "report-export",
    title: "SLP Progress Report",
    description: "One-tap PDF export for your speech-language pathologist.",
    tag: "Clinical",
    zone: null,
    illustration: "map",
    duration: "1 min",
  },
  {
    id: "avatar-game",
    title: "Voice Balloon (kids)",
    description: "A playful breath-support game.",
    tag: "Vocal",
    zone: "warmup",
    illustration: "balloon",
    duration: "3 mins",
  },
  {
    id: "minimal-pairs",
    title: "Minimal Pair Trainer",
    description: "Practice sound pairs CLP speech often blurs, like pig/big.",
    tag: "Accuracy",
    zone: "sentences",
    illustration: "detective",
    duration: "5 mins",
  },
  {
    id: "speed-challenge",
    title: "Speed Challenge",
    description: "Say 5 words correctly before the timer runs out.",
    tag: "Guided",
    zone: "words",
    illustration: "rainbow",
    duration: "2 mins",
  },
];

const FILTERS = ["All Tools", "Feedback", "Guided", "Accuracy", "Vocal", "Visual", "Clinical"];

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

export default function PracticeHub({ activeExercise: activeExerciseProp, onExerciseChange, onOpenTodaySession }) {
  const [localActive, setLocalActive] = useState(null);
  const isControlled = onExerciseChange !== undefined;
  const activeExercise = isControlled ? activeExerciseProp : localActive;
  const setActiveExercise = isControlled ? onExerciseChange : setLocalActive;

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All Tools");
  const [streak, setStreak] = useState(null);

  // Real state (not fabricated): "done"/"continue"/"start" for the Daily
  // Pick card, exactly mirroring the same status logic used to word the
  // link before this restyle.
  const [todaySessionStatus, setTodaySessionStatus] = useState("start");

  useEffect(() => {
    const s = getStreakState();
    setStreak(s);
    const today = new Date().toISOString().slice(0, 10);
    if (s.lastDate === today) {
      setTodaySessionStatus("done");
      return;
    }
    getResumeState()
      .then((resume) => {
        if (resume && resume.stepIndex > 0) setTodaySessionStatus("continue");
      })
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    return TOOLS.filter((t) => {
      const matchesFilter = filter === "All Tools" || t.tag === filter;
      const matchesQuery = !query.trim() || t.title.toLowerCase().includes(query.trim().toLowerCase());
      return matchesFilter && matchesQuery;
    });
  }, [query, filter]);

  if (activeExercise) {
    const ActiveComponent = EXERCISE_COMPONENTS[activeExercise];
    if (ActiveComponent) {
      const extraProps =
        activeExercise === "quick-packs" ? { onOpenCustomDeck: () => setActiveExercise("deck-builder") } : {};
      return <ActiveComponent onBack={() => setActiveExercise(null)} {...extraProps} />;
    }
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good Morning!" : hour < 18 ? "Good Afternoon!" : "Good Evening!";
  const dailyPickLabel =
    todaySessionStatus === "done" ? "Practice again" : todaySessionStatus === "continue" ? "Continue Session" : "Start Session";

  return (
    <div className="app-shell">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h1 className="display-heading" style={{ fontSize: 22, margin: 0 }}>
            {greeting}
          </h1>
          <p className="exercise-sub" style={{ margin: "2px 0 0" }}>Which tool shall we use today?</p>
        </div>
        {streak && (
          <div className="stat-card-v2" style={{ flex: "none", padding: "8px 14px", flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Flame className="w-4 h-4" style={{ color: "#d9762c" }} />
            <div>
              <p className="stat-card-v2-value" style={{ fontSize: 15 }}>{streak.currentStreak}</p>
              <p className="stat-card-v2-label" style={{ fontSize: 9 }}>day streak</p>
            </div>
          </div>
        )}
      </div>

      <div className="library-search">
        <Search className="w-4 h-4" style={{ color: "#9a968d" }} />
        <input
          placeholder="Search tools..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search practice tools"
        />
      </div>

      <div className="filter-chip-row">
        {FILTERS.map((f) => (
          <button
            key={f}
            className={`filter-chip${filter === f ? " filter-chip-active" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      <h2 className="display-heading" style={{ fontSize: 16, margin: "4px 0 8px" }}>Exercise Tools</h2>

      <div className="tool-card-grid">
        {filtered.map((t, i) => (
          <motion.button
            key={t.id}
            className="tool-card"
            onClick={() => setActiveExercise(t.id)}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03, duration: 0.3, ease: "easeOut" }}
          >
            <div className="tool-card-illustration" data-zone={t.zone}>
              <Illustration name={t.illustration} zone={t.zone} size={80} fill className="tool-card-illustration-img" alt="" />
              <span className="tool-card-tag">{t.tag}</span>
            </div>
            <div className="tool-card-body">
              <p className="tool-card-title">{t.title}</p>
              <p className="tool-card-desc">{t.description}</p>
              <span className="tool-card-duration">
                <Clock className="w-3 h-3" /> {t.duration}
              </span>
            </div>
          </motion.button>
        ))}
        {filtered.length === 0 && (
          <p className="exercise-sub" style={{ gridColumn: "1 / -1" }}>No tools match that search.</p>
        )}
      </div>

      {onOpenTodaySession && (
        <button className="daily-pick-card" onClick={onOpenTodaySession}>
          <span className="eyebrow-label" style={{ color: "rgba(255,255,255,0.7)", display: "flex", alignItems: "center", gap: 6 }}>
            <Sparkles className="w-3.5 h-3.5" /> Daily pick
          </span>
          <p style={{ fontFamily: "var(--serif-font)", fontSize: 19, fontWeight: 700, margin: "6px 0 4px" }}>
            Today's Guided Session
          </p>
          <p style={{ margin: "0 0 14px", fontSize: 13, opacity: 0.85 }}>
            The full 5-step routine - breathing, sounds, words, and sentences.
          </p>
          <span className="btn-pill btn-pill-secondary" style={{ background: "white", color: "var(--ink-deep)", width: "auto", padding: "10px 18px", display: "inline-flex" }}>
            {dailyPickLabel}
          </span>
        </button>
      )}

      <div className="pro-tip-card" style={{ marginBottom: 12 }}>
        <div className="icon-circle" style={{ background: "var(--svara-yellow-soft)" }}>
          <Star className="w-4 h-4" style={{ color: "#a9800f" }} />
        </div>
        <div>
          <p className="eyebrow-label" style={{ marginBottom: 2 }}>Pro tip</p>
          <p style={{ margin: 0, fontSize: 13, fontStyle: "italic", color: "#57544b" }}>"{getTipOfTheDay()}"</p>
        </div>
      </div>
    </div>
  );
}
