import { useEffect, useState } from "react";
import { Clock, Flame, Trophy, TrendingUp, Sparkles, ChevronRight, CheckCircle2 } from "lucide-react";
import { markPracticeToday, getStreakState, getNextMilestone } from "../../lib/streaks";
import { getAllSessionHistory } from "../../lib/db";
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
 * "Celebration" step: confetti + a real recap. The recap numbers (session
 * duration, items practiced today, average accuracy today, next streak
 * milestone) are computed from actual session-history/streak data saved
 * during this sitting - no invented XP/points economy or fabricated
 * per-sound commentary, per the "no fake percentages" requirement. The
 * Visily reference's quoted line ("Your 'Ah' sounds were significantly
 * steadier...") is a specific claim this app has no real data to back, so
 * it's replaced with the genuine accuracy number instead.
 *
 * Never-stuck guarantee: this screen already saves the session the moment
 * it mounts (markPracticeToday, above), so the session is safe even if the
 * patient closes the app right here. On top of the explicit buttons, an
 * auto-return-home timer fires after a few seconds so nobody is ever left
 * parked on a "you're done" screen with nothing happening.
 */
function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const AUTO_RETURN_MS = 8000;

export default function SessionSummaryStep({ onGoHome, onGoToProgress, onGoToLibrary }) {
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
        const totalDurationSec = todayRows.reduce((s, r) => s + (r.durationSec || 0), 0);
        setRecap({ itemsPracticed: todayRows.length, avgAccuracy: avg, durationMin: Math.max(1, Math.round(totalDurationSec / 60)) });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => onGoHome?.(), AUTO_RETURN_MS);
    return () => clearTimeout(t);
  }, [onGoHome]);

  const milestone = getNextMilestone(streak?.currentStreak ?? 0);
  const justHitMilestone = milestone === null ? null : streak?.badges?.[streak.badges.length - 1];

  return (
    <div data-zone="celebration" style={{ textAlign: "center" }}>
      <div className="illustration-frame" data-zone="celebration" style={{ width: "100%", height: 190, position: "relative", marginBottom: 14 }}>
        <ConfettiBurst count={30} />
        <Trophy className="w-12 h-12" style={{ color: "var(--zone-celebration)" }} />
      </div>

      <h2 className="display-heading" style={{ fontSize: 24, margin: "0 0 6px" }}>Amazing Work!</h2>
      <p className="exercise-sub" style={{ margin: "0 0 16px" }}>
        You finished your daily practice. Every sound counts toward your progress.
      </p>

      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        <div className="stat-card-v2" style={{ alignItems: "center" }}>
          <div className="icon-circle" style={{ background: "var(--svara-sky-soft)" }}>
            <Clock className="w-4 h-4" style={{ color: "#2f7bb0" }} />
          </div>
          <p className="stat-card-v2-label">Duration</p>
          <p className="stat-card-v2-value">{recap ? `${recap.durationMin} min` : "—"}</p>
        </div>
        <div className="stat-card-v2" style={{ alignItems: "center" }}>
          <div className="icon-circle" style={{ background: "var(--svara-coral-soft)" }}>
            <Flame className="w-4 h-4" style={{ color: "#c1502e" }} />
          </div>
          <p className="stat-card-v2-label">Streak</p>
          <p className="stat-card-v2-value">{streak?.currentStreak ?? 1} days</p>
        </div>
      </div>

      <div className="zone-card" style={{ textAlign: "left", marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <div className="icon-circle" style={{ background: "var(--ink-deep)" }}>
            <Trophy className="w-4 h-4" style={{ color: "white" }} />
          </div>
          <div>
            <p className="eyebrow-label" style={{ margin: 0 }}>
              {justHitMilestone ? "Milestone unlocked" : "Next milestone"}
            </p>
            <p style={{ margin: 0, fontWeight: 700 }}>
              {justHitMilestone ? `${justHitMilestone}-Day Streak` : milestone ? `${milestone.target}-Day Streak` : "All streak badges earned"}
            </p>
          </div>
        </div>
        {recap && recap.avgAccuracy !== null && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
              <span>Session Accuracy</span>
              <strong>{recap.avgAccuracy}%</strong>
            </div>
            <div className="mini-progress-track" style={{ background: "#e3dfd6" }}>
              <div className="mini-progress-fill" style={{ background: "var(--ink-deep)", width: `${recap.avgAccuracy}%` }} />
            </div>
          </>
        )}
      </div>

      <p className="eyebrow-label" style={{ textAlign: "left", margin: "0 0 8px" }}>What's next</p>
      <button className="help-contact-row" onClick={onGoToProgress}>
        <div className="icon-circle" style={{ background: "var(--svara-emerald-soft)" }}>
          <TrendingUp className="w-4 h-4" style={{ color: "var(--ink-deep)" }} />
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>View Progress Report</p>
          <p className="exercise-sub" style={{ margin: 0 }}>Check your weekly trends</p>
        </div>
        <ChevronRight className="w-4 h-4" style={{ color: "#9a968d" }} />
      </button>
      {onGoToLibrary && (
        <button className="help-contact-row" onClick={onGoToLibrary}>
          <div className="icon-circle" style={{ background: "var(--svara-sky-soft)" }}>
            <Sparkles className="w-4 h-4" style={{ color: "#2f7bb0" }} />
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>Explore Library</p>
            <p className="exercise-sub" style={{ margin: 0 }}>More tools and games</p>
          </div>
          <ChevronRight className="w-4 h-4" style={{ color: "#9a968d" }} />
        </button>
      )}

      <button className="btn-pill btn-pill-primary" style={{ marginTop: 14 }} onClick={onGoHome}>
        <CheckCircle2 className="w-4 h-4" /> Done for today
      </button>
    </div>
  );
}
