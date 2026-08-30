import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Mic2, Dumbbell, TrendingUp, UserRound, ClipboardList, ArrowRight } from "lucide-react";
import ProgressRing from "../components/ProgressRing";
import Logo from "../components/Logo";
import { getStreakState } from "../lib/streaks";
import { getAllSessionHistory, getSetting } from "../lib/db";

function greetingForHour(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const QUICK_ACTIONS = [
  { path: "/reconstruct", label: "Reconstruct", icon: Mic2, accent: "qa-teal" },
  { path: "/practice", label: "Practice", icon: Dumbbell, accent: "qa-amber" },
  { path: "/progress", label: "Progress", icon: TrendingUp, accent: "qa-coral" },
  { path: "/profile", label: "Profile", icon: UserRound, accent: "qa-purple" },
];

const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.07, duration: 0.4, ease: "easeOut" },
  }),
};

export default function Home({ navigate }) {
  const [streak, setStreak] = useState(null);
  const [recent, setRecent] = useState([]);
  const [avgAccuracy, setAvgAccuracy] = useState(null);
  // Homework assignment isn't a built feature yet - no clinician-side UI
  // writes this setting. Reads honestly and shows an empty state rather
  // than fabricating an assignment.
  const [homework, setHomework] = useState(null);

  useEffect(() => {
    setStreak(getStreakState());
    getAllSessionHistory()
      .then((rows) => {
        const sorted = [...rows].sort((a, b) => new Date(b.date) - new Date(a.date));
        setRecent(sorted.slice(0, 4));
        if (sorted.length > 0) {
          const avg = sorted.reduce((s, r) => s + (r.accuracyPct || 0), 0) / sorted.length;
          setAvgAccuracy(avg);
        }
      })
      .catch(() => {});
    getSetting("clinicianHomework", null).then(setHomework).catch(() => {});
  }, []);

  const hour = new Date().getHours();

  return (
    <div className="app-shell home-shell">
      {/* Hero banner - replaces the standalone CTA capsule with a proper
          banner section: greeting + logo mark + a CTA integrated into it,
          not floating on its own as an oversized pill. */}
      <motion.div
        className="hero-banner"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
      >
        <div className="hero-banner-top">
          <div>
            <p className="home-eyebrow">{greetingForHour(hour)}</p>
            <h1 className="home-hero-greeting">Ready to practice?</h1>
          </div>
          <Logo size={30} className="hero-banner-logo" />
        </div>
        <button className="hero-banner-cta" onClick={() => navigate("/reconstruct")}>
          <span>Start Voice Reconstruction</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </motion.div>

      <motion.div
        className="home-quick-actions"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={1}
      >
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.path}
              className={`home-quick-action ${action.accent}`}
              onClick={() => navigate(action.path)}
            >
              <Icon className="w-5 h-5" />
              <span>{action.label}</span>
            </button>
          );
        })}
      </motion.div>

      <div className="dashboard-cards-row">
        <motion.div
          className="dashboard-card"
          variants={fadeUp}
          initial="hidden"
          animate="show"
          custom={2}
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
            custom={3}
          >
            <span className="sentence-label">Recent accuracy</span>
            <ProgressRing pct={avgAccuracy} />
          </motion.div>
        )}
      </div>

      <motion.div
        className="analysis-card home-homework-card"
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={4}
      >
        <span className="sentence-label">
          <ClipboardList className="w-3.5 h-3.5 inline mr-1" />
          Clinician homework
        </span>
        {homework ? (
          <p className="dashboard-exercise-title">{homework}</p>
        ) : (
          <p className="exercise-sub" style={{ margin: "6px 0 0" }}>
            No homework assigned yet — your clinician can add practice targets from the
            Clinician Dashboard.
          </p>
        )}
      </motion.div>

      {recent.length > 0 && (
        <motion.div variants={fadeUp} initial="hidden" animate="show" custom={5}>
          <span className="sentence-label">Recent recordings</span>
          <div className="dashboard-recent-list">
            {recent.map((r, i) => (
              <div key={r.id || i} className="dashboard-recent-item">
                <span className="dashboard-recent-text">{r.targetText || r.promptText}</span>
                <span className="dashboard-recent-accuracy">
                  {typeof r.accuracyPct === "number" ? `${Math.round(r.accuracyPct)}%` : "—"}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
}
