import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Flame, Target as TargetIcon, Calendar, Award, ChevronDown, TrendingUp, Gauge, CalendarCheck } from "lucide-react";
import Illustration from "../components/Illustration";
import BarTrendChart from "../components/BarTrendChart";
import MonthCalendar from "../components/MonthCalendar";
import WeeklyPracticeChart from "../components/WeeklyPracticeChart";
import RecordingComparison from "../components/RecordingComparison";
import ErrorBoundary from "../components/ErrorBoundary";
import { getStreakState, STREAK_MILESTONES } from "../lib/streaks";
import { getAllSessionHistory } from "../lib/db";
import { getScoreStatus } from "../lib/scoreLanguage";
import { getTipForToday } from "../lib/proTips";
import { groupHistoryByWord, getBestImprovement } from "../lib/wordGroups";
import { getWeakSounds } from "../lib/recommendedWords";
import PatientApp from "./PatientApp";

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.35, ease: "easeOut" },
  }),
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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

function dayKey(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * Real per-day average accuracy for the last 7 days, from actual
 * session-history rows - the data behind the "Weekly Accuracy" bar chart.
 * A day with no scored attempts gets `value: null` (rendered as a dashed
 * ghost bar by BarTrendChart), never a fabricated 0%.
 */
function computeWeeklyAccuracy(history) {
  const today = new Date();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    days.push(d);
  }
  const byDay = {};
  history.forEach((r) => {
    if (typeof r.accuracyPct !== "number") return;
    const key = dayKey(new Date(r.date));
    if (!key) return;
    (byDay[key] ||= []).push(r.accuracyPct);
  });
  return days.map((d) => {
    const key = dayKey(d);
    const scores = byDay[key];
    return {
      label: DAY_LABELS[d.getDay()],
      value: scores?.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : null,
    };
  });
}

/** Real minutes practiced per day, summed from each row's actual durationSec. */
function computeMinutesByDate(history) {
  const map = {};
  history.forEach((r) => {
    const key = dayKey(new Date(r.date));
    if (!key || typeof r.durationSec !== "number") return;
    map[key] = (map[key] || 0) + r.durationSec / 60;
  });
  Object.keys(map).forEach((k) => (map[k] = Math.round(map[k])));
  return map;
}

/** Real average model confidence (see backend model.py) across today's
 *  scored recordings - "—" if the backend version in use never returned
 *  one, rather than a guess. */
function computeTodaysConfidence(history) {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const scores = history
    .filter((r) => new Date(r.date).getTime() >= todayStart.getTime() && typeof r.confidencePct === "number")
    .map((r) => r.confidencePct);
  return scores.length ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) : null;
}

/** % of the last 30 real calendar days with at least one practice row -
 *  "monthly consistency" as an honest percentage, not a streak count. */
function computeMonthlyConsistency(history) {
  const days = new Set();
  const cutoff = Date.now() - 30 * 86400000;
  history.forEach((r) => {
    const t = new Date(r.date).getTime();
    if (t >= cutoff) {
      const key = dayKey(new Date(r.date));
      if (key) days.add(key);
    }
  });
  return Math.round((days.size / 30) * 100);
}

export default function ProgressDashboard({ navigate }) {
  const [streak, setStreak] = useState(null);
  const [history, setHistory] = useState([]);
  const [expandedWords, setExpandedWords] = useState(() => new Set());

  useEffect(() => {
    setStreak(getStreakState());
    getAllSessionHistory()
      .then((rows) => {
        const sorted = [...rows].sort((a, b) => new Date(a.date) - new Date(b.date));
        setHistory(sorted);
      })
      .catch(() => {});
  }, []);

  const sessionDates = history.map((r) => r.date).filter(Boolean);
  const recentHistory = [...history].reverse().slice(0, 4);
  const scored = history.filter((r) => typeof r.accuracyPct === "number");
  const avgAccuracy = scored.length ? Math.round(scored.reduce((s, r) => s + r.accuracyPct, 0) / scored.length) : null;
  const weeklyAccuracy = computeWeeklyAccuracy(history);
  const minutesByDate = computeMinutesByDate(history);
  const weeklyMinutesTotal = Object.entries(minutesByDate)
    .filter(([date]) => Date.now() - new Date(date).getTime() < 7 * 86400000)
    .reduce((s, [, v]) => s + v, 0);
  const wordGroups = groupHistoryByWord(history);
  const bestImprovement = getBestImprovement(wordGroups);
  const [hardestSound] = getWeakSounds(history, { limit: 1 });
  const todaysConfidence = computeTodaysConfidence(history);
  const monthlyConsistency = computeMonthlyConsistency(history);

  const toggleWord = (key) => {
    setExpandedWords((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Honest "new milestone" signal: only true the same day the streak
  // actually crossed one of the real thresholds in streaks.js - not shown
  // retroactively every time this page loads.
  const todayKey = new Date().toISOString().slice(0, 10);
  const isNewMilestone = streak && streak.lastDate === todayKey && STREAK_MILESTONES.includes(streak.currentStreak);

  return (
    <div className="app-shell">
      <h1 className="session-header-title" style={{ marginBottom: 14 }}>
        Progress
      </h1>

      {isNewMilestone && (
        <motion.div
          className="progress-milestone-banner"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div>
            <span className="progress-milestone-eyebrow">New Milestone</span>
            <p className="progress-milestone-title">{streak.currentStreak}-Day Streak</p>
            <p className="progress-milestone-sub">
              You've practiced {streak.currentStreak} days in a row. Real, measured, and worth celebrating.
            </p>
          </div>
          <Illustration name="confetti" zone={null} accentColor="#e8c368" accentSoft="rgba(255,255,255,0.16)" size={52} />
        </motion.div>
      )}

      <motion.div className="session-complete-stat-row" variants={fadeUp} initial="hidden" animate="show" custom={0}>
        <div className="session-complete-stat">
          <span className="session-complete-stat-icon" style={{ background: "var(--svara-coral-soft)", color: "#c1604a" }}>
            <Flame className="w-4 h-4" />
          </span>
          <p className="session-complete-stat-label">Current streak</p>
          <p className="session-complete-stat-value">{streak?.currentStreak ?? 0} days</p>
        </div>
        <div className="session-complete-stat">
          <span className="session-complete-stat-icon" style={{ background: "var(--svara-mint-soft)", color: "#2c6e58" }}>
            <TargetIcon className="w-4 h-4" />
          </span>
          <p className="session-complete-stat-label">Avg accuracy</p>
          <p className="session-complete-stat-value">{avgAccuracy !== null ? `${avgAccuracy}%` : "—"}</p>
        </div>
      </motion.div>

      {/* New Progress cards, per the redesign doc: longest word improved,
          hardest sound, today's confidence, monthly consistency - all real,
          computed from actual session-history rows (see the compute*
          helpers above), "—" whenever there isn't enough real data yet
          rather than a placeholder number. */}
      <motion.div className="progress-insight-grid" variants={fadeUp} initial="hidden" animate="show" custom={1}>
        <div className="progress-insight-card">
          <span className="progress-insight-icon"><TrendingUp className="w-4 h-4" /></span>
          <p className="progress-insight-label">Longest word improved</p>
          <p className="progress-insight-value" style={{ textTransform: "capitalize" }}>
            {bestImprovement ? bestImprovement.group.label : "—"}
          </p>
          {bestImprovement && (
            <p className="progress-insight-sub">
              +{Math.round(bestImprovement.delta)}% ({Math.round(bestImprovement.first.accuracyPct)}% → {Math.round(bestImprovement.latest.accuracyPct)}%)
            </p>
          )}
        </div>
        <div className="progress-insight-card">
          <span className="progress-insight-icon" style={{ background: "var(--svara-coral-soft)", color: "#c1604a" }}><TargetIcon className="w-4 h-4" /></span>
          <p className="progress-insight-label">Hardest sound</p>
          <p className="progress-insight-value" style={{ textTransform: "uppercase" }}>
            {hardestSound ? hardestSound.sound : "—"}
          </p>
          {hardestSound && <p className="progress-insight-sub">Flagged {hardestSound.count}× in attempts</p>}
        </div>
        <div className="progress-insight-card">
          <span className="progress-insight-icon" style={{ background: "var(--svara-sky-soft)", color: "#2e7ab5" }}><Gauge className="w-4 h-4" /></span>
          <p className="progress-insight-label">Today's confidence</p>
          <p className="progress-insight-value">{todaysConfidence !== null ? `${todaysConfidence}%` : "—"}</p>
          {todaysConfidence === null && <p className="progress-insight-sub">No scored recording today yet</p>}
        </div>
        <div className="progress-insight-card">
          <span className="progress-insight-icon" style={{ background: "var(--svara-lavender-soft)", color: "#7c5cbf" }}><CalendarCheck className="w-4 h-4" /></span>
          <p className="progress-insight-label">Monthly consistency</p>
          <p className="progress-insight-value">{monthlyConsistency}%</p>
          <p className="progress-insight-sub">Days practiced, last 30 days</p>
        </div>
      </motion.div>

      {/* Progress "hero", per the redesign doc: the word-improvement story
          (Day 1 -> Day 7 -> Day 30, real playback/waveform/transcript per
          attempt via WordDetailPage) is the first real feature below the
          headline stats, not buried under charts. */}
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={2}>
        <ErrorBoundary compact label="RecordingComparison" compactMessage="Word comparison couldn't load.">
          <RecordingComparison onOpenWord={(word) => navigate?.(`/progress/word/${encodeURIComponent(word)}`)} />
        </ErrorBoundary>
      </motion.div>

      <motion.div className="step-stage-card" variants={fadeUp} initial="hidden" animate="show" custom={3}>
        <span className="sentence-label">Weekly Accuracy</span>
        <p className="exercise-sub" style={{ margin: "2px 0 0" }}>
          Each bar is one day's real average — not a smoothed trend line, so a quiet day never gets
          implied data it didn't earn.
        </p>
        <BarTrendChart data={weeklyAccuracy} showAverage />
      </motion.div>

      <motion.div className="step-stage-card" variants={fadeUp} initial="hidden" animate="show" custom={4}>
        <div className="home-v2-section-head" style={{ marginBottom: 0 }}>
          <span className="sentence-label">Daily Practice</span>
          <span className="progress-weekly-minutes-total">{Math.round(weeklyMinutesTotal)} min this week</span>
        </div>
        <p className="exercise-sub" style={{ margin: "2px 0 0" }}>
          Minutes of real recorded practice time this week.
        </p>
        <WeeklyPracticeChart sessionDates={sessionDates} minutesByDate={minutesByDate} />
      </motion.div>

      <motion.div className="step-stage-card" variants={fadeUp} initial="hidden" animate="show" custom={5}>
        <MonthCalendar sessionDates={sessionDates} />
        <div className="dashboard-streak-inline" style={{ marginTop: 12 }}>
          <span className="streak-flame">🔥</span>
          <span className="streak-number">{streak?.currentStreak ?? 0}</span>
          <span className="streak-label">day streak · {streak?.longestStreak ?? 0} longest</span>
        </div>
      </motion.div>

      {recentHistory.length > 0 && (
        <motion.div variants={fadeUp} initial="hidden" animate="show" custom={6}>
          <div className="home-v2-section-head">
            <p className="home-v2-section-title">Recent Sessions</p>
          </div>
          {recentHistory.map((r, i) => {
            const status = getScoreStatus({
              accuracyPct: r.accuracyPct,
              recognizedText: r.recognizedText,
              durationSec: r.durationSec,
            });
            return (
              <div key={r.id || i} className="progress-recent-row">
                <span className="progress-recent-icon">
                  <Calendar className="w-4 h-4" />
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="progress-recent-title">{r.exercise || r.targetText || r.promptText || "Practice"}</span>
                  <span className="progress-recent-sub">{timeAgo(r.date)}</span>
                </span>
                {typeof r.accuracyPct === "number" ? (
                  <span className="progress-recent-score">{Math.round(r.accuracyPct)}%</span>
                ) : (
                  <span className="progress-recent-score progress-recent-score-neutral">{status.label}</span>
                )}
              </div>
            );
          })}
        </motion.div>
      )}

      {/* "Replace [the endless recording history] with collapsible groups...
          ▶ Pig (4 attempts) -> Day 1, Day 5, Day 12" - one row per practiced
          word/sentence (2+ real attempts - see lib/wordGroups.js), expanding
          to every real attempt's date and score instead of one flat list
          that only ever grows. */}
      {wordGroups.length > 0 && (
        <motion.div variants={fadeUp} initial="hidden" animate="show" custom={7}>
          <div className="home-v2-section-head">
            <p className="home-v2-section-title">Practice History</p>
          </div>
          <div className="progress-history-list">
            {wordGroups
              .slice()
              .sort((a, b) => b.entries.length - a.entries.length)
              .map((g) => {
                const isOpen = expandedWords.has(g.key);
                return (
                  <div key={g.key} className="progress-history-group">
                    <button className="progress-history-group-head" onClick={() => toggleWord(g.key)}>
                      <ChevronDown className={`w-4 h-4 progress-history-chevron${isOpen ? " progress-history-chevron-open" : ""}`} />
                      <span className="progress-history-group-title" style={{ textTransform: "capitalize" }}>{g.label}</span>
                      <span className="progress-history-group-count">{g.entries.length} attempts</span>
                    </button>
                    {isOpen && (
                      <div className="progress-history-attempts">
                        {g.entries.map((r, i) => (
                          <button
                            key={r.id || i}
                            className="progress-history-attempt-row"
                            onClick={() => navigate?.(`/progress/word/${encodeURIComponent(g.label)}`)}
                          >
                            <span>{new Date(r.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                            <span>{typeof r.accuracyPct === "number" ? `${Math.round(r.accuracyPct)}%` : "—"}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </motion.div>
      )}

      <motion.div className="step-therapist-tip-card" variants={fadeUp} initial="hidden" animate="show" custom={8}>
        <Award className="w-5 h-5" style={{ color: "#2c6e58" }} />
        <p className="step-therapist-tip-quote">"{getTipForToday()}"</p>
        <p className="step-therapist-tip-signoff">Your Therapy Assistant</p>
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
