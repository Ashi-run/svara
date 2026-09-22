import { useEffect, useState } from "react";
import { Flame, ChevronRight, Heart } from "lucide-react";
import { getStreakState } from "../lib/streaks";
import { getAllSessionHistory } from "../lib/db";
import { groupHistoryByWord, getBestImprovement } from "../lib/wordGroups";
import WeeklyPracticeChart from "../components/WeeklyPracticeChart";
import Illustration from "../components/Illustration";

/**
 * Per the Phase 1 audit: a parent deciding whether practice happens today
 * doesn't need a spectrogram or an accuracy percentage - they need "is this
 * working." This screen deliberately shows NO raw clinical scores anywhere;
 * word improvement is described in words ("getting clearer"), not numbers.
 * The full numeric Progress view is always one tap away for anyone who
 * wants it (a parent taking data to the SLP, for instance).
 */
export default function ParentView({ navigate }) {
  const [streak, setStreak] = useState(() => getStreakState());
  const [sessionDates, setSessionDates] = useState([]);
  const [improvingWord, setImprovingWord] = useState(null);
  const [weekCount, setWeekCount] = useState(0);

  useEffect(() => {
    setStreak(getStreakState());
    getAllSessionHistory()
      .then((rows) => {
        setSessionDates(rows.map((r) => r.date));
        const groups = groupHistoryByWord(rows);
        const best = getBestImprovement(groups);
        setImprovingWord(best?.group?.label || null);

        const weekAgo = Date.now() - 7 * 86400000;
        setWeekCount(rows.filter((r) => new Date(r.date).getTime() >= weekAgo).length);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="app-shell home-shell">
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}>
        <Illustration name="parent" zone={null} accentColor="var(--svara-coral)" accentSoft="var(--svara-coral-soft)" size={72} />
      </div>
      <p className="home-eyebrow" style={{ textAlign: "center" }}>Parent view</p>
      <h1 className="home-hero-greeting" style={{ marginBottom: 16, textAlign: "center" }}>
        Here's how practice is going
      </h1>

      <div className="home-stat-row">
        <div className="home-stat-card">
          <Flame className="w-4 h-4" style={{ color: "#c1793a" }} />
          <p className="home-stat-value">{streak?.currentStreak ?? 0}</p>
          <p className="home-stat-label">day streak</p>
        </div>
        <div className="home-stat-card">
          <Heart className="w-4 h-4" style={{ color: "#3e6b64" }} />
          <p className="home-stat-value">{weekCount}</p>
          <p className="home-stat-label">practices this week</p>
        </div>
      </div>

      <div className="analysis-card" style={{ marginBottom: 14 }}>
        <span className="sentence-label">This week's practice</span>
        <WeeklyPracticeChart sessionDates={sessionDates} />
      </div>

      {improvingWord ? (
        <button
          className="home-teaser-card"
          onClick={() => navigate(`/progress/word/${encodeURIComponent(improvingWord)}`)}
        >
          <div>
            <p className="exercise-sub" style={{ margin: "0 0 4px" }}>Good news</p>
            <p className="dashboard-exercise-title" style={{ margin: 0, textTransform: "capitalize" }}>
              "{improvingWord}" is getting clearer
            </p>
          </div>
          <ChevronRight className="w-5 h-5" style={{ color: "#9a968d" }} />
        </button>
      ) : (
        <div className="home-challenge-card">
          <p className="exercise-sub" style={{ margin: 0 }}>
            Keep practicing daily - improvement stories will show up here once a word has been
            practiced a few times.
          </p>
        </div>
      )}

      <button
        className="recorder-btn"
        style={{ marginTop: 16, width: "100%" }}
        onClick={() => navigate("/progress")}
      >
        See full progress details
      </button>
    </div>
  );
}
