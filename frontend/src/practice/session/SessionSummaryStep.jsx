import { useEffect, useState } from "react";
import { PartyPopper } from "lucide-react";
import { markPracticeToday, getStreakState } from "../../lib/streaks";

/**
 * markPracticeToday() is called exactly ONCE here, for the whole completed
 * session - not once per step. Before this batch, several standalone
 * exercises (PhonemeFocusPractice, DeckBuilder, MPTTimer, AvatarGame,
 * PhonemeReview, SpeechMirror) each called it independently; wrapped as
 * session steps, that would have counted one sitting as 5 separate days of
 * practice. Those exercises still call it themselves when used standalone
 * via /practice/more - only the session-step versions route through here.
 */
export default function SessionSummaryStep({ onGoHome, onGoToProgress }) {
  // Streak read directly at init - only markPracticeToday() (a genuine
  // one-time side effect on an external store) belongs in the effect below.
  const [streak, setStreak] = useState(() => getStreakState());

  useEffect(() => {
    markPracticeToday();
    setStreak(getStreakState());
  }, []);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <PartyPopper className="w-10 h-10" style={{ color: "#3e6b64" }} />
      <h2 style={{ margin: "10px 0 4px" }}>Session complete</h2>
      <p className="exercise-sub">Nice work today — that's everything for now.</p>

      <div className="session-summary-stat" style={{ margin: "16px 0", width: "100%", maxWidth: 220 }}>
        <p style={{ fontSize: 26, fontWeight: 600, margin: 0 }}>{streak?.currentStreak ?? 1}</p>
        <p className="exercise-sub" style={{ margin: 0 }}>day streak</p>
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
