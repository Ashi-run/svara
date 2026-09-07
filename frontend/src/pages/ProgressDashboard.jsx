import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import AccuracyTrendChart from "../components/AccuracyTrendChart";
import MonthCalendar from "../components/MonthCalendar";
import WeeklyPracticeChart from "../components/WeeklyPracticeChart";
import RecordingComparison from "../components/RecordingComparison";
import { getStreakState } from "../lib/streaks";
import { getAllSessionHistory } from "../lib/db";
import PatientApp from "./PatientApp";

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.35, ease: "easeOut" },
  }),
};

function timeAgo(dateStr) {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function ProgressDashboard() {
  const [streak, setStreak] = useState(null);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    setStreak(getStreakState());
    getAllSessionHistory()
      .then((rows) => {
        const sorted = [...rows].sort((a, b) => new Date(a.date) - new Date(b.date));
        setHistory(sorted);
      })
      .catch(() => {});
  }, []);

  const accuracyPoints = history
    .filter((r) => typeof r.accuracyPct === "number")
    .slice(-14)
    .map((r) => r.accuracyPct);

  const sessionDates = history.map((r) => r.date).filter(Boolean);
  const recentHistory = [...history].reverse().slice(0, 8);

  return (
    <div className="app-shell">
      <header>
        <h1>Progress</h1>
      </header>

      <motion.div
        className="stats-row"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={0}
      >
        <div className="stats-cell">
          <span className="stats-value">{history.length}</span>
          <span className="stats-label">Recordings</span>
        </div>
        <div className="stats-cell">
          <span className="stats-value">{streak?.longestStreak ?? 0}</span>
          <span className="stats-label">Longest streak</span>
        </div>
      </motion.div>

      <motion.div
        className="analysis-card"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={1}
        style={{ marginBottom: 12 }}
      >
        <span className="sentence-label">Accuracy trend — last {accuracyPoints.length || 0} sessions</span>
        <AccuracyTrendChart points={accuracyPoints} />
      </motion.div>

      <motion.div
        className="analysis-card"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={1}
        style={{ marginBottom: 12 }}
      >
        <span className="sentence-label">This week</span>
        <WeeklyPracticeChart sessionDates={sessionDates} />
      </motion.div>

      <motion.div
        className="analysis-card"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={2}
        style={{ marginBottom: 12 }}
      >
        <MonthCalendar sessionDates={sessionDates} />
        <div className="dashboard-streak-inline" style={{ marginTop: 12 }}>
          <span className="streak-flame">🔥</span>
          <span className="streak-number">{streak?.currentStreak ?? 0}</span>
          <span className="streak-label">day streak</span>
        </div>
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={3}>
        <RecordingComparison />
      </motion.div>

      {recentHistory.length > 0 && (
        <motion.div
          className="analysis-card"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          custom={4}
          style={{ marginBottom: 12 }}
        >
          <span className="sentence-label">Recording history</span>
          <div className="dashboard-recent-list" style={{ marginTop: 8 }}>
            {recentHistory.map((r, i) => (
              <div key={r.id || i} className="dashboard-recent-item">
                <div>
                  <span className="dashboard-recent-text">{r.targetText || r.promptText}</span>
                  <br />
                  <span className="history-timestamp">{timeAgo(r.date)}</span>
                </div>
                <span className="dashboard-recent-accuracy">
                  {typeof r.accuracyPct === "number" ? `${Math.round(r.accuracyPct)}%` : "—"}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={4}>
        <span className="sentence-label" style={{ display: "block", margin: "8px 0" }}>
          Record &amp; review
        </span>
      </motion.div>

      {/* Existing Patient View functionality - unchanged, fully preserved. */}
      <PatientApp />
    </div>
  );
}
