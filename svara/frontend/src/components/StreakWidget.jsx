import { useEffect, useState } from "react";
import { getStreakState } from "../lib/streaks";

const BADGE_LABELS = { 3: "3-day", 7: "1-week", 14: "2-week", 30: "1-month" };

export default function StreakWidget() {
  const [state, setState] = useState(null);

  useEffect(() => {
    setState(getStreakState());
    // refresh if another tab/exercise updates it
    const onFocus = () => setState(getStreakState());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  if (!state) return null;

  return (
    <div className="streak-widget">
      <div className="streak-count">
        <span className="streak-flame">🔥</span>
        <span className="streak-number">{state.currentStreak}</span>
        <span className="streak-label">day streak</span>
      </div>
      {state.badges.length > 0 && (
        <div className="badge-row">
          {state.badges.map((b) => (
            <span key={b} className="badge-pill">
              🏅 {BADGE_LABELS[b] || `${b}-day`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
