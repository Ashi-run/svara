import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Trophy } from "lucide-react";
import AccuracyTrendChart from "../components/AccuracyTrendChart";
import MonthCalendar from "../components/MonthCalendar";
import WeeklyPracticeChart from "../components/WeeklyPracticeChart";
import RecordingComparison from "../components/RecordingComparison";
import ErrorBoundary from "../components/ErrorBoundary";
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

export default function ProgressDashboard({ navigate }) {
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
        <h1 className="display-heading" style={{ fontSize: 22 }}>Progress</h1>
      </header>

      {streak?.badges?.length > 0 && (
        <motion.div className="milestone-card-v2" variants={fadeUp} initial="hidden" animate="show" custom={0} style={{ marginBottom: 14 }}>
          <div className="icon-circle icon-circle-lg">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <p className="eyebrow-label" style={{ color: "rgba(255,255,255,0.7)" }}>Milestone reached</p>
            <p style={{ margin: "2px 0 0", fontWeight: 700 }}>
              {streak.badges[streak.badges.length - 1]}-day streak unlocked
            </p>
          </div>
        </motion.div>
      )}

      {/* Hero, per Phase 3's wireframe: the word-improvement story is the
          first thing on Progress, not buried under the streak/trend cards. */}
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={0}>
        <ErrorBoundary compact label="RecordingComparison" compactMessage="Word comparison couldn't load.">
          <RecordingComparison onOpenWord={(word) => navigate?.(`/progress/word/${encodeURIComponent(word)}`)} />
        </ErrorBoundary>
      </motion.div>

      <motion.div
        style={{ display: "flex", gap: 10, marginTop: 12 }}
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={1}
      >
        <div className="stat-card-v2">
          <p className="stat-card-v2-value">{history.length}</p>
          <p className="stat-card-v2-label">Recordings</p>
        </div>
        <div className="stat-card-v2">
          <p className="stat-card-v2-value">{streak?.longestStreak ?? 0}</p>
          <p className="stat-card-v2-label">Longest streak</p>
        </div>
      </motion.div>

      <motion.div
        className="analysis-card"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={2}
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
        custom={2}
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
        custom={3}
        style={{ marginBottom: 12 }}
      >
        <MonthCalendar sessionDates={sessionDates} />
        <div className="dashboard-streak-inline" style={{ marginTop: 12 }}>
          <span className="streak-flame">🔥</span>
          <span className="streak-number">{streak?.currentStreak ?? 0}</span>
          <span className="streak-label">day streak</span>
        </div>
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

      {/* Existing Patient View functionality - unchanged, fully preserved.
          Nested in its own boundary: a crash in the record/review/playback
          flow should not take down the calendar, streak, and word-comparison
          cards above it - those are independently useful even if this isn't. */}
      <ErrorBoundary compact label="PatientApp-in-Progress" compactMessage="The record & review panel couldn't load.">
        <PatientApp />
      </ErrorBoundary>
    </div>
  );
}
