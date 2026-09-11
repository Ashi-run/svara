import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Flame, TrendingUp, ClipboardList, PlayCircle, ChevronRight } from "lucide-react";
import { getStreakState } from "../lib/streaks";
import { getAllSessionHistory } from "../lib/db";
import { getHomework, hasHomework } from "../lib/clinicianHomework";
import { groupHistoryByWord, getBestImprovement } from "../lib/wordGroups";
import { getResumeState } from "../lib/sessionResume";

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

/**
 * Redesigned per the Phase 3 wireframe: one primary action, a 2-up stat
 * row, a clinician-challenge card, and a single "hear your improvement"
 * teaser - replacing the old quick-actions grid (fully redundant with the
 * bottom nav) and the flat recent-recordings list (superseded by the
 * teaser + the richer Progress/WordDetailPage view).
 */
export default function Home({ navigate }) {
  const [streak, setStreak] = useState(null);
  const [weeklyTrend, setWeeklyTrend] = useState(null);
  const [homework, setHomework] = useState(null);
  const [improvement, setImprovement] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [resume, setResume] = useState(null);

  useEffect(() => {
    setStreak(getStreakState());
    getAllSessionHistory()
      .then((rows) => {
        setWeeklyTrend(computeWeeklyTrend(rows));
        const groups = groupHistoryByWord(rows);
        setImprovement(getBestImprovement(groups));
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
    // Homework is written by ClinicianAssignPanel (Batch 6) - reads
    // honestly and shows an empty state rather than fabricating one.
    getHomework().then(setHomework).catch(() => {});
    getResumeState().then(setResume).catch(() => {});
  }, []);

  const hour = new Date().getHours();

  return (
    <div className="app-shell home-shell">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <p className="home-eyebrow">{greetingForHour(hour)}</p>
        <h1 className="home-hero-greeting" style={{ marginBottom: 16 }}>
          Ready for today's practice?
        </h1>
      </motion.div>

      <motion.button
        className="home-primary-card"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={1}
        onClick={() => navigate("/practice")}
      >
        <div>
          <p className="home-primary-card-label">Today's session</p>
          <p className="home-primary-card-title">
            {resume ? `Continue practice · step ${resume.stepIndex + 1} of 5` : "Start today's practice"}
          </p>
          {!resume && (
            <p style={{ margin: "4px 0 0", fontSize: 13, opacity: 0.85 }}>Estimated time: 8 minutes</p>
          )}
        </div>
        <PlayCircle className="w-7 h-7" />
      </motion.button>

      <motion.div className="home-stat-row" variants={fadeUp} initial="hidden" animate="show" custom={2}>
        <div className="home-stat-card">
          <Flame className="w-4 h-4" style={{ color: "#c1793a" }} />
          <p className="home-stat-value">{streak?.currentStreak ?? 0}</p>
          <p className="home-stat-label">day streak</p>
        </div>
        <div className="home-stat-card">
          <TrendingUp className="w-4 h-4" style={{ color: "#3e6b64" }} />
          <p className="home-stat-value">
            {weeklyTrend === null ? "—" : `${weeklyTrend > 0 ? "+" : ""}${weeklyTrend}%`}
          </p>
          <p className="home-stat-label">{weeklyTrend === null ? "not enough data yet" : "this week"}</p>
        </div>
      </motion.div>

      <motion.div className="home-challenge-card" variants={fadeUp} initial="hidden" animate="show" custom={3}>
        <span className="sentence-label">
          <ClipboardList className="w-3.5 h-3.5 inline mr-1" />
          Today's challenge (set by your SLP)
        </span>
        {hasHomework(homework) ? (
          <div style={{ margin: "6px 0 0" }}>
            {(homework.sounds?.length > 0 || homework.words?.length > 0) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: homework.note ? 6 : 0 }}>
                {homework.sounds.map((s) => (
                  <span key={s} className="deck-bank-word-added" style={{ cursor: "default" }}>
                    /{s}/
                  </span>
                ))}
                {homework.words.map((w) => (
                  <span key={w} className="deck-bank-word" style={{ cursor: "default" }}>
                    {w}
                  </span>
                ))}
              </div>
            )}
            {homework.note && (
              <p className="dashboard-exercise-title" style={{ margin: 0 }}>
                {homework.note}
              </p>
            )}
          </div>
        ) : (
          <p className="exercise-sub" style={{ margin: "6px 0 0" }}>
            No homework assigned yet — your clinician can add practice targets from the Clinician
            Dashboard.
          </p>
        )}
      </motion.div>

      {loaded && improvement && (
        <motion.button
          className="home-teaser-card"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          custom={4}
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
    </div>
  );
}
