import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Flame, Trophy, ClipboardList, PlayCircle, ChevronRight, Plus, Star } from "lucide-react";
import { getStreakState, getNextMilestone } from "../lib/streaks";
import { getAllSessionHistory } from "../lib/db";
import { getHomework, hasHomework } from "../lib/clinicianHomework";
import { groupHistoryByWord, getBestImprovement } from "../lib/wordGroups";
import { getResumeState } from "../lib/sessionResume";
import Illustration from "../components/Illustration";
import { getTipOfTheDay } from "../lib/proTips";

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
    transition: { delay: i * 0.07, duration: 0.4, ease: "easeOut" },
  }),
};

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

/** Real trailing-7-day average accuracy, or null without enough data. */
function computeAvgAccuracy(history) {
  const now = Date.now();
  const DAY = 86400000;
  const recent = history.filter(
    (r) => now - new Date(r.date).getTime() < 7 * DAY && typeof r.accuracyPct === "number"
  );
  if (!recent.length) return null;
  return Math.round(recent.reduce((s, r) => s + r.accuracyPct, 0) / recent.length);
}

// The guided session's 4 practice steps, shown as a horizontal "Today's
// Focus" row - real structure of what today's session contains (see
// DailySessionRunner), not fabricated content. Duration is a rough
// estimate matching the session's overall ~8 minute figure.
const FOCUS_STEPS = [
  { key: "warmup", label: "Breathing", illustration: "breathing", zone: "warmup", minutes: 2 },
  { key: "sounds", label: "Sound Practice", illustration: "lips", zone: "sounds", minutes: 2 },
  { key: "words", label: "Word Practice", illustration: "tongue", zone: "words", minutes: 2 },
  { key: "sentences", label: "Sentences", illustration: "stars", zone: "sentences", minutes: 2 },
];

// Generic, non-personalized practice tips - app copy, not simulated user
// data. See lib/proTips.js (shared with the Practice Library).

export default function Home({ navigate }) {
  const [streak, setStreak] = useState(null);
  const [weeklyTrend, setWeeklyTrend] = useState(null);
  const [avgAccuracy, setAvgAccuracy] = useState(null);
  const [homework, setHomework] = useState(null);
  const [improvement, setImprovement] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [resume, setResume] = useState(null);

  useEffect(() => {
    setStreak(getStreakState());
    getAllSessionHistory()
      .then((rows) => {
        setWeeklyTrend(computeWeeklyTrend(rows));
        setAvgAccuracy(computeAvgAccuracy(rows));
        const groups = groupHistoryByWord(rows);
        setImprovement(getBestImprovement(groups));
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
    getHomework().then(setHomework).catch(() => {});
    getResumeState().then(setResume).catch(() => {});
  }, []);

  const hour = new Date().getHours();
  const milestone = streak ? getNextMilestone(streak.currentStreak) : null;
  const practicedToday = streak?.lastDate === new Date().toISOString().slice(0, 10);
  const tipOfTheDay = getTipOfTheDay();

  const heroGoalTitle = hasHomework(homework)
    ? homework.note || (homework.sounds?.[0] && `Practicing /${homework.sounds[0]}/`) || "Today's Practice"
    : "Today's Practice";

  return (
    <div className="app-shell home-shell">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <p className="eyebrow-label">Ready for your session?</p>
        <h1 className="display-heading" style={{ fontSize: 26, margin: "4px 0 16px" }}>
          {greetingForHour(hour)}!
        </h1>
      </motion.div>

      <motion.button
        className="home-primary-card"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={1}
        onClick={() => navigate("/practice/session")}
      >
        <div>
          <p className="home-primary-card-label">
            <ClipboardList className="w-3 h-3 inline" style={{ marginRight: 4 }} />
            Current goal
          </p>
          <p className="home-primary-card-title" style={{ fontFamily: "var(--serif-font)" }}>
            {heroGoalTitle}
          </p>
          <p style={{ margin: "6px 0 0", fontSize: 12, opacity: 0.85 }}>
            {resume ? `Step ${resume.stepIndex + 1} of 5` : "Step 1 of 5"} · Estimated time: 8 minutes
          </p>
        </div>
        <span className="btn-pill btn-pill-secondary" style={{ marginTop: 12, background: "white", color: "var(--ink-deep)", width: "auto", padding: "10px 18px" }}>
          <PlayCircle className="w-4 h-4" />
          {resume ? "Continue Practice" : "Start Practice"}
        </span>
      </motion.button>

      <motion.div className="home-stat-row" variants={fadeUp} initial="hidden" animate="show" custom={2}>
        <div className="stat-card-v2">
          <div className="icon-circle" style={{ background: "#fdece0" }}>
            <Flame className="w-4 h-4" style={{ color: "#d9762c" }} />
          </div>
          <p className="stat-card-v2-value">{streak?.currentStreak ?? 0}</p>
          <p className="stat-card-v2-label">Day streak</p>
          {practicedToday && <span className="stat-card-v2-pill">Practiced today</span>}
        </div>
        <div className="stat-card-v2">
          <div className="icon-circle" style={{ background: "#eaf3ee" }}>
            <Trophy className="w-4 h-4" style={{ color: "var(--ink-deep)" }} />
          </div>
          <p className="stat-card-v2-value">{avgAccuracy === null ? "—" : `${avgAccuracy}%`}</p>
          <p className="stat-card-v2-label">Accuracy avg</p>
          {weeklyTrend !== null && (
            <span className="stat-card-v2-pill">{weeklyTrend > 0 ? "↑" : weeklyTrend < 0 ? "↓" : "→"} {Math.abs(weeklyTrend)}%</span>
          )}
        </div>
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={3} style={{ margin: "18px 0 4px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 className="display-heading" style={{ fontSize: 17, margin: 0 }}>
            Today's Focus
          </h2>
          <button
            className="back-btn"
            style={{ margin: 0, fontSize: 12 }}
            onClick={() => navigate("/practice/session")}
          >
            View All
          </button>
        </div>
        <div className="hscroll-row">
          {FOCUS_STEPS.map((s) => (
            <button key={s.key} className="hscroll-card" onClick={() => navigate("/practice/session")}>
              <Illustration
                name={s.illustration}
                zone={s.zone}
                size={128}
                className="hscroll-card-illustration"
                alt={s.label}
              />
              <span className="hscroll-card-label">{s.label}</span>
              <p style={{ margin: "2px 0 0", fontSize: 11, color: "#9a968d" }}>{s.minutes}m</p>
            </button>
          ))}
        </div>
      </motion.div>

      {milestone && (
        <motion.div className="milestone-card-v2" variants={fadeUp} initial="hidden" animate="show" custom={4} style={{ marginTop: 16 }}>
          <div className="icon-circle icon-circle-lg">
            <Trophy className="w-6 h-6" />
          </div>
          <div style={{ flex: 1 }}>
            <p className="eyebrow-label" style={{ color: "rgba(255,255,255,0.7)" }}>Upcoming milestone</p>
            <p style={{ margin: "2px 0 6px", fontWeight: 700 }}>{milestone.target}-Day Streak</p>
            <div className="mini-progress-track">
              <div
                className="mini-progress-fill"
                style={{ width: `${Math.min(100, (100 * (streak?.currentStreak ?? 0)) / milestone.target)}%` }}
              />
            </div>
            <p style={{ margin: "6px 0 0", fontSize: 12, opacity: 0.85 }}>{milestone.daysLeft} days left</p>
          </div>
        </motion.div>
      )}

      <motion.div className="pro-tip-card" variants={fadeUp} initial="hidden" animate="show" custom={5} style={{ marginTop: 14 }}>
        <div className="icon-circle" style={{ background: "var(--svara-yellow-soft)" }}>
          <Star className="w-4 h-4" style={{ color: "#a9800f" }} />
        </div>
        <div>
          <p className="eyebrow-label" style={{ marginBottom: 2 }}>Pro tip</p>
          <p style={{ margin: 0, fontSize: 13, fontStyle: "italic", color: "#57544b" }}>"{tipOfTheDay}"</p>
        </div>
      </motion.div>

      {loaded && improvement && (
        <motion.button
          className="home-teaser-card"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          custom={6}
          style={{ marginTop: 14 }}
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

      <button className="fab-button" onClick={() => navigate("/practice")} aria-label="Open Practice Library">
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
}
