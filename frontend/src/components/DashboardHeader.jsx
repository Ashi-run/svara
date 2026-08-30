import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { getStreakState } from "../lib/streaks";
import { getAllSessionHistory } from "../lib/db";

function greetingForHour(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

// Deterministic "today's exercise" pick - same suggestion all day, changes
// tomorrow. Seeded from the date so it's not random on every render.
function pickTodaysExercise(exercises) {
  const seed = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return exercises[hash % exercises.length];
}

function ProgressRing({ pct }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, pct)) / 100) * circumference;
  return (
    <svg width="84" height="84" viewBox="0 0 84 84" className="progress-ring">
      <circle cx="42" cy="42" r={radius} fill="none" stroke="var(--ring-track, #E3DFD6)" strokeWidth="8" />
      <motion.circle
        cx="42"
        cy="42"
        r={radius}
        fill="none"
        stroke="#3E6B64"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={circumference}
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: offset }}
        transition={{ duration: 0.9, ease: "easeOut" }}
        transform="rotate(-90 42 42)"
      />
      <text x="42" y="47" textAnchor="middle" fontSize="18" fontWeight="600" fill="currentColor">
        {Math.round(pct)}%
      </text>
    </svg>
  );
}

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.35, ease: "easeOut" },
  }),
};

/**
 * Dashboard header for PracticeHub - greeting, streak, recent recordings,
 * progress ring, and today's suggested exercise. Purely additive: sits
 * above the existing exercise list, which is untouched.
 */
export default function DashboardHeader({ exercises, onPickExercise }) {
  const [streak, setStreak] = useState(null);
  const [recent, setRecent] = useState([]);
  const [avgAccuracy, setAvgAccuracy] = useState(null);

  useEffect(() => {
    setStreak(getStreakState());
    getAllSessionHistory()
      .then((rows) => {
        const sorted = [...rows].sort((a, b) => new Date(b.date) - new Date(a.date));
        setRecent(sorted.slice(0, 3));
        if (sorted.length > 0) {
          const avg =
            sorted.reduce((s, r) => s + (r.accuracyPct || 0), 0) / sorted.length;
          setAvgAccuracy(avg);
        }
      })
      .catch(() => {});
  }, []);

  const hour = new Date().getHours();
  const todaysExercise = pickTodaysExercise(exercises);

  return (
    <div className="dashboard-header">
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={0}>
        <h2 className="dashboard-greeting">{greetingForHour(hour)}</h2>
        <p className="exercise-sub">Ready to practice today?</p>
      </motion.div>

      <div className="dashboard-cards-row">
        <motion.div
          className="dashboard-card"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          custom={1}
        >
          <span className="sentence-label">Streak</span>
          <div className="dashboard-streak-inline">
            <span className="streak-flame">🔥</span>
            <span className="streak-number">{streak?.currentStreak ?? 0}</span>
            <span className="streak-label">days</span>
          </div>
        </motion.div>

        {avgAccuracy !== null && (
          <motion.div
            className="dashboard-card"
            variants={fadeUp}
            initial="hidden"
            animate="show"
            custom={2}
          >
            <span className="sentence-label">Recent accuracy</span>
            <ProgressRing pct={avgAccuracy} />
          </motion.div>
        )}

        <motion.div
          className="dashboard-card dashboard-card-wide"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          custom={3}
        >
          <span className="sentence-label">Today's exercise</span>
          <p className="dashboard-exercise-title">{todaysExercise.title}</p>
          <button className="deck-add-btn" onClick={() => onPickExercise(todaysExercise.id)}>
            Start
          </button>
        </motion.div>
      </div>

      {recent.length > 0 && (
        <motion.div variants={fadeUp} initial="hidden" animate="show" custom={4}>
          <span className="sentence-label">Recent recordings</span>
          <div className="dashboard-recent-list">
            {recent.map((r, i) => (
              <motion.div
                key={r.id || i}
                className="dashboard-recent-item"
                variants={fadeUp}
                initial="hidden"
                animate="show"
                custom={5 + i}
              >
                <span className="dashboard-recent-text">{r.targetText || r.promptText}</span>
                <span className="dashboard-recent-accuracy">
                  {typeof r.accuracyPct === "number" ? `${Math.round(r.accuracyPct)}%` : "—"}
                </span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
}
