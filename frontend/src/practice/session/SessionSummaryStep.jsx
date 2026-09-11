import { useEffect, useState } from "react";
import { markPracticeToday, getStreakState } from "../../lib/streaks";
import { getAllSessionHistory } from "../../lib/db";
import Illustration from "../../components/Illustration";
import ConfettiBurst from "../../components/ConfettiBurst";

/**
 * markPracticeToday() is called exactly ONCE here, for the whole completed
 * session - not once per step. Before this batch, several standalone
 * exercises (PhonemeFocusPractice, DeckBuilder, MPTTimer, AvatarGame,
 * PhonemeReview, SpeechMirror) each called it independently; wrapped as
 * session steps, that would have counted one sitting as 5 separate days of
 * practice. Those exercises still call it themselves when used standalone
 * via /practice/more - only the session-step versions route through here.
 *
 * "Celebration" step: confetti + a real recap. The recap numbers (items
 * practiced today, average accuracy today) are computed from actual
 * session-history rows saved during this sitting - no invented XP/points
 * economy, per the "no fake percentages" code-quality requirement.
 *
 * Never-stuck guarantee: this screen already saves the session the moment
 * it mounts (markPracticeToday, above), so the session is safe even if the
 * patient closes the app right here. On top of the two explicit buttons,
 * an auto-return-home timer fires after a few seconds so nobody is ever
 * left parked on a "you're done" screen with nothing happening.
 */
function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const AUTO_RETURN_MS = 6000;

export default function SessionSummaryStep({ onGoHome, onGoToProgress }) {
  // Streak read directly at init - only markPracticeToday() (a genuine
  // one-time side effect on an external store) belongs in the effect below.
  const [streak, setStreak] = useState(() => getStreakState());
  const [recap, setRecap] = useState(null);

  useEffect(() => {
    markPracticeToday();
    setStreak(getStreakState());
    getAllSessionHistory()
      .then((rows) => {
        const todayStart = startOfToday();
        const todayRows = rows.filter((r) => new Date(r.date).getTime() >= todayStart);
        const scored = todayRows.filter((r) => typeof r.accuracyPct === "number");
        const avg = scored.length ? Math.round(scored.reduce((s, r) => s + r.accuracyPct, 0) / scored.length) : null;
        setRecap({ itemsPracticed: todayRows.length, avgAccuracy: avg });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => onGoHome?.(), AUTO_RETURN_MS);
    return () => clearTimeout(t);
  }, [onGoHome]);

  return (
    <div data-zone="celebration" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <ConfettiBurst />
      <Illustration name="trophy" zone="celebration" size={72} />
      <h2 style={{ margin: "10px 0 4px" }}>Today's practice complete!</h2>
      <p className="exercise-sub">Nice work today — that streak is protected.</p>

      <div style={{ display: "flex", gap: 10, margin: "16px 0", width: "100%", maxWidth: 320 }}>
        <div className="zone-card" style={{ flex: 1, padding: "14px 10px" }}>
          <p style={{ fontSize: 24, fontWeight: 600, margin: 0 }}>{streak?.currentStreak ?? 1}</p>
          <p className="exercise-sub" style={{ margin: 0 }}>day streak</p>
        </div>
        <div className="zone-card" style={{ flex: 1, padding: "14px 10px" }}>
          <p style={{ fontSize: 24, fontWeight: 600, margin: 0 }}>{recap ? recap.itemsPracticed : "—"}</p>
          <p className="exercise-sub" style={{ margin: 0 }}>items practiced</p>
        </div>
        {recap && recap.avgAccuracy !== null && (
          <div className="zone-card" style={{ flex: 1, padding: "14px 10px" }}>
            <p style={{ fontSize: 24, fontWeight: 600, margin: 0 }}>{recap.avgAccuracy}%</p>
            <p className="exercise-sub" style={{ margin: 0 }}>today's clarity</p>
          </div>
        )}
      </div>

      <button className="recorder-btn recorder-btn-primary" style={{ width: "100%", maxWidth: 260 }} onClick={onGoToProgress}>
        See my progress
      </button>
      <button className="recorder-btn" style={{ width: "100%", maxWidth: 260, marginTop: 8 }} onClick={onGoHome}>
        Back to home
      </button>
    </div>
  );
}
