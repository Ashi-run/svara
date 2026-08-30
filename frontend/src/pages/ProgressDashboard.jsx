import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import AccuracyTrendChart from "../components/AccuracyTrendChart";
import StreakCalendar from "../components/StreakCalendar";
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

  return (
    <div className="app-shell">
      <header>
        <h1>Progress</h1>
      </header>

      <motion.div
        className="analysis-card"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={0}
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
        <span className="sentence-label">Practice calendar — last 28 days</span>
        <StreakCalendar sessionDates={sessionDates} />
        <div className="dashboard-streak-inline" style={{ marginTop: 10 }}>
          <span className="streak-flame">🔥</span>
          <span className="streak-number">{streak?.currentStreak ?? 0}</span>
          <span className="streak-label">day streak</span>
        </div>
      </motion.div>

      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={2}>
        <span className="sentence-label" style={{ display: "block", margin: "8px 0" }}>
          Record &amp; review
        </span>
      </motion.div>

      {/* Existing Patient View functionality - unchanged, fully preserved. */}
      <PatientApp />
    </div>
  );
}
