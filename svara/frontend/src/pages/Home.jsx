import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Flame,
  Trophy,
  PlayCircle,
  ChevronRight,
  Timer,
  ListChecks,
  Star,
  Plus,
} from "lucide-react";
import { getStreakState, STREAK_MILESTONES } from "../lib/streaks";
import { getTipForToday } from "../lib/proTips";
import { getAllSessionHistory } from "../lib/db";
import { getHomework, hasHomework } from "../lib/clinicianHomework";
import { groupHistoryByWord, getBestImprovement } from "../lib/wordGroups";
import { getResumeState } from "../lib/sessionResume";
import { hasRatedToday, saveRating } from "../lib/selfEval";
import { useBackendHealth } from "../hooks/useBackendHealth";
import Illustration from "../components/Illustration";
import MoodCheckSheet from "../components/MoodCheckSheet";

function greetingForHour(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.4, ease: "easeOut" },
  }),
};

const TOTAL_SESSION_STEPS = 5; // warm-up, sounds, words, sentences, celebration
const SESSION_MINUTES = 8;

/** Real week-over-week accuracy delta, or null if there isn't enough data
 *  in both windows to say anything honest about a trend. */
function computeWeeklyTrend(history) {
  const now = Date.now();
  const DAY = 86400000;
  const inWindow = (r, startDaysAgo, endDaysAgo) => {
    const age = now - new Date(r.date).getTime();
    return age >= endDaysAgo * DAY && age < startDaysAgo * DAY && typeof r.accuracyPct === "number";
  };
  const thisWeek = history.filter((r) => inWindow(r, 7, 0));
  const lastWeek = history.filter((r) => inWindow(r, 14, 7));
  if (thisWeek.length === 0 || lastWeek.length === 0) return null;
  const avg = (arr) => arr.reduce((s, r) => s + r.accuracyPct, 0) / arr.length;
  return Math.round(avg(thisWeek) - avg(lastWeek));
}

/** Overall accuracy average across all history, or null if there's none yet. */
function computeAverageAccuracy(history) {
  const scored = history.filter((r) => typeof r.accuracyPct === "number");
  if (scored.length === 0) return null;
  return Math.round(scored.reduce((s, r) => s + r.accuracyPct, 0) / scored.length);
}

function nextMilestone(currentStreak) {
  const found = STREAK_MILESTONES.find((m) => m > currentStreak);
  return found ?? Math.ceil((currentStreak + 1) / 30) * 30;
}

const FOCUS_ITEMS = [
  { key: "breathing", label: "Breathing", zone: "warmup", minutes: 3, illustration: "breathing" },
  { key: "sounds", label: "Lip Placement", zone: "sounds", minutes: 5, illustration: "lips" },
  { key: "words", label: "Tongue Placement", zone: "words", minutes: 4, illustration: "tongue" },
  { key: "sentences", label: "Sentence Builder", zone: "sentences", minutes: 5, illustration: "map" },
];

/**
 * Home, redesigned to match the Visily "Today's Practice" mockup: a status
 * bar, an emerald goal card that starts/resumes the guided session, a
 * streak + accuracy stat row, a "Today's Focus" horizontal scroller, an
 * upcoming-milestone card, and a pro-tip card. All numbers are still driven
 * by the same real hooks (streaks.js, db.js history, clinicianHomework.js,
 * sessionResume.js) - only the presentation changed.
 */
export default function Home({ navigate }) {
  const [streak, setStreak] = useState(null);
  const [weeklyTrend, setWeeklyTrend] = useState(null);
  const [avgAccuracy, setAvgAccuracy] = useState(null);
  const [homework, setHomework] = useState(null);
  const [improvement, setImprovement] = useState(null);
  const [resume, setResume] = useState(null);
  const [showMorningMood, setShowMorningMood] = useState(false);
  const { status } = useBackendHealth();

  useEffect(() => {
    setStreak(getStreakState());
    getAllSessionHistory()
      .then((rows) => {
        setWeeklyTrend(computeWeeklyTrend(rows));
        setAvgAccuracy(computeAverageAccuracy(rows));
        const groups = groupHistoryByWord(rows);
        setImprovement(getBestImprovement(groups));
      })
      .catch(() => {});
    getHomework().then(setHomework).catch(() => {});
    getResumeState().then(setResume).catch(() => {});
    // "When the app opens, show a bottom sheet: 'How does your voice feel
    // today?'" - Home is the landing screen, so this is checked once here
    // rather than adding a global app-open hook. This reuses the same
    // "pre"/"post" store the SLP PDF report already reads (lib/selfEval.js)
    // instead of a second, disconnected mood store - "today" is real
    // localStorage state, so this is a plain sync check, not async.
    setShowMorningMood(!hasRatedToday("pre"));
  }, []);

  const hour = new Date().getHours();
  const tip = getTipForToday();

  const currentStreak = streak?.currentStreak ?? 0;
  const milestone = nextMilestone(currentStreak);
  const milestonePct = Math.min(100, Math.round((currentStreak / milestone) * 100));
  const daysLeft = Math.max(0, milestone - currentStreak);

  const goalTitle = hasHomework(homework) && homework.note ? homework.note : "Mastering Vowel Articulation";
  const stepLabel = resume ? `Step ${resume.stepIndex + 1} of ${TOTAL_SESSION_STEPS}` : `Step 1 of ${TOTAL_SESSION_STEPS}`;

  return (
    <div className="app-shell home-shell home-v2-shell">
      <div className="home-v2-topbar">
        <div>
          <p className="home-eyebrow" style={{ marginBottom: 4 }}>
            Ready for your session?
          </p>
          <h1 className="home-hero-greeting" style={{ marginBottom: 0 }}>
            {greetingForHour(hour)}
          </h1>
        </div>
        <span className="home-v2-connected">
          <span className={`home-v2-connected-dot${status !== "healthy" ? " is-offline" : ""}`} />
          {status === "healthy" ? "Connected" : status === "checking" ? "Checking" : "Offline"}
        </span>
      </div>

      <motion.button
        className="home-goal-card"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={1}
        onClick={() => navigate("/practice")}
      >
        <span className="home-goal-decor" aria-hidden="true" />
        <p className="home-goal-eyebrow">Current goal</p>
        <p className="home-goal-title">{goalTitle}</p>
        <div className="home-goal-meta">
          <span>
            <ListChecks className="w-3.5 h-3.5" /> {stepLabel}
          </span>
          <span>
            <Timer className="w-3.5 h-3.5" /> {SESSION_MINUTES} mins total
          </span>
        </div>
        <span className="home-goal-cta">
          <PlayCircle className="w-5 h-5" />
          {resume ? "Continue Practice" : "Start Practice"}
        </span>
      </motion.button>

      <motion.div className="home-v2-stat-row" variants={fadeUp} initial="hidden" animate="show" custom={2}>
        <div className="home-v2-stat-card">
          <div className="home-v2-stat-icon" style={{ background: "var(--svara-peach-soft)" }}>
            <Flame className="w-4 h-4" style={{ color: "#c1793a" }} />
          </div>
          <p className="home-v2-stat-value">{currentStreak}</p>
          <p className="home-v2-stat-label">Day streak</p>
          <span className={`home-v2-stat-delta${currentStreak === 0 ? " is-flat" : ""}`}>
            {currentStreak === 0 ? "Start today" : "Keep it going"}
          </span>
        </div>
        <div className="home-v2-stat-card">
          <div className="home-v2-stat-icon" style={{ background: "var(--svara-yellow-soft)" }}>
            <Trophy className="w-4 h-4" style={{ color: "#c1943a" }} />
          </div>
          <p className="home-v2-stat-value">{avgAccuracy === null ? "—" : `${avgAccuracy}%`}</p>
          <p className="home-v2-stat-label">Accuracy avg</p>
          <span className={`home-v2-stat-delta${weeklyTrend === null ? " is-flat" : ""}`}>
            {weeklyTrend === null ? "Not enough data" : `${weeklyTrend > 0 ? "↑" : weeklyTrend < 0 ? "↓" : "→"} ${Math.abs(weeklyTrend)}%`}
          </span>
        </div>
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={3}>
        <div className="home-v2-section-head">
          <p className="home-v2-section-title">Today's Focus</p>
          <button className="home-v2-section-link" onClick={() => navigate("/practice/more")}>
            View All <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="home-v2-focus-row">
          {FOCUS_ITEMS.map((item) => (
            <button key={item.key} className="home-v2-focus-card" onClick={() => navigate("/practice/more")}>
              <div className="home-v2-focus-thumb">
                <Illustration name={item.illustration} zone={item.zone} size={118} />
                <span className="home-v2-focus-time">
                  <Timer className="w-3 h-3" /> {item.minutes}m
                </span>
              </div>
              <p className="home-v2-focus-label">{item.label}</p>
            </button>
          ))}
        </div>
      </motion.div>

      <motion.div className="home-v2-milestone-card" variants={fadeUp} initial="hidden" animate="show" custom={4}>
        <div className="home-v2-milestone-icon">
          <Trophy className="w-5 h-5" />
        </div>
        <div className="home-v2-milestone-body">
          <p className="home-v2-milestone-eyebrow">Upcoming milestone</p>
          <p className="home-v2-milestone-title">{milestone}-Day Streak</p>
          <div className="home-v2-milestone-track">
            <div className="home-v2-milestone-fill" style={{ width: `${milestonePct}%` }} />
          </div>
          <span className="home-v2-milestone-days">
            {daysLeft === 0 ? "Milestone reached!" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
          </span>
        </div>
      </motion.div>

      <motion.div className="home-v2-tip-card" variants={fadeUp} initial="hidden" animate="show" custom={5}>
        <div className="home-v2-tip-icon">
          <Star className="w-4 h-4" />
        </div>
        <div>
          <p className="home-v2-tip-title">Pro Tip</p>
          <p className="home-v2-tip-text">"{tip}"</p>
        </div>
      </motion.div>

      {improvement && (
        <motion.button
          className="home-teaser-card"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          custom={6}
          onClick={() => navigate(`/progress/word/${encodeURIComponent(improvement.group.label)}`)}
        >
          <div>
            <p className="exercise-sub" style={{ margin: "0 0 4px" }}>
              Hear yourself improve
            </p>
            <p className="dashboard-exercise-title" style={{ margin: 0, textTransform: "capitalize" }}>
              "{improvement.group.label}": {Math.round(improvement.first.accuracyPct)}% →{" "}
              {Math.round(improvement.latest.accuracyPct)}%
            </p>
          </div>
          <ChevronRight className="w-5 h-5" style={{ color: "#9a968d" }} />
        </motion.button>
      )}

      <div className="home-v2-fab-wrap">
        <button className="home-v2-fab" onClick={() => navigate("/practice/more")} aria-label="Quick start practice">
          <Plus className="w-6 h-6" />
        </button>
      </div>

      <MoodCheckSheet
        open={showMorningMood}
        when="morning"
        onAnswer={(value) => {
          setShowMorningMood(false);
          saveRating("pre", value);
        }}
      />
    </div>
  );
}
