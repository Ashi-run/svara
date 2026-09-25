import { useEffect, useState } from "react";
import { Trophy, Clock, Flame, TrendingUp, Sparkles, ArrowRight } from "lucide-react";
import { markPracticeToday, getStreakState } from "../../lib/streaks";
import { getAllSessionHistory } from "../../lib/db";
import { hasRatedToday, saveRating } from "../../lib/selfEval";
import ConfettiBurst from "../../components/ConfettiBurst";
import MoodCheckSheet from "../../components/MoodCheckSheet";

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
 * practiced today, average accuracy today, real elapsed session duration
 * from `startedAt`) are computed from actual session-history rows saved
 * during this sitting - no invented XP/points economy, no fabricated
 * "vowel clarity expert" style quote, per the "no fake data" requirement.
 * The "Milestone unlocked" card only appears when markPracticeToday()
 * actually returns a new real streak badge (3/7/14/30 days).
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

const AUTO_RETURN_MS = 6000; // matches ConfettiBurst's default 5.5s fall window, per "confetti visible for 5-6 seconds before returning to Today"

export default function SessionSummaryStep({ onGoHome, onGoToProgress, onGoToMoreTools, onGoToSpeechMirror, startedAt }) {
  // Streak read directly at init - only markPracticeToday() (a genuine
  // one-time side effect on an external store) belongs in the effect below.
  const [streak, setStreak] = useState(() => getStreakState());
  const [newBadge, setNewBadge] = useState(null);
  const [recap, setRecap] = useState(null);
  // "After practice, show a popup: 'How does your voice feel now?'" -
  // checked synchronously (lib/selfEval.js is plain localStorage), and the
  // auto-return timer waits for this to be answered/skipped before it
  // starts counting, so it's never raced or skipped past.
  const [showEveningMood, setShowEveningMood] = useState(() => !hasRatedToday("post"));

  useEffect(() => {
    const result = markPracticeToday();
    setStreak(getStreakState());
    setNewBadge(result?.newBadge ?? null);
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
    if (showEveningMood) return;
    const t = setTimeout(() => onGoHome?.(), AUTO_RETURN_MS);
    return () => clearTimeout(t);
  }, [showEveningMood, onGoHome]);

  const durationMin = startedAt ? Math.max(1, Math.round((Date.now() - startedAt) / 60000)) : null;

  return (
    <div data-zone="celebration" className="session-complete-shell">
      <div className="session-complete-hero">
        <ConfettiBurst count={26} />
        {/* Deliberately NOT using the real trophy.png placeholder here: it's
            a full labeled "card" (image + "Trophy / placeholder — replace
            me" banner), designed for grid tiles, not an 84px circular
            badge - dropping it in as a raw <img> here would clip the label
            and look broken, undoing the explicitly reported/fixed
            centering. Once real (transparent, icon-style) trophy art
            replaces the placeholder, swap this for
            <img src={getIllustrationUrl("trophy")} .../> the same way
            SessionSummaryStep's sibling cards already do it. */}
        <span className="session-complete-trophy">
          <Trophy className="w-10 h-10" style={{ color: "#fff" }} />
        </span>
      </div>

      <h1 className="session-complete-title">Amazing Work!</h1>
      <p className="session-complete-sub">
        You finished today's practice. Every sound counts toward your progress.
      </p>

      <div className="session-complete-stat-row">
        <div className="session-complete-stat">
          <span className="session-complete-stat-icon" style={{ background: "var(--svara-sky-soft)", color: "#2e7ab5" }}>
            <Clock className="w-4 h-4" />
          </span>
          <p className="session-complete-stat-label">Duration</p>
          <p className="session-complete-stat-value">{durationMin ? `${durationMin} min` : "—"}</p>
        </div>
        <div className="session-complete-stat">
          <span className="session-complete-stat-icon" style={{ background: "var(--svara-coral-soft)", color: "#c1604a" }}>
            <Flame className="w-4 h-4" />
          </span>
          <p className="session-complete-stat-label">Streak</p>
          <p className="session-complete-stat-value">{streak?.currentStreak ?? 1} days</p>
        </div>
      </div>

      <div className="session-complete-milestone-card">
        <div className="session-complete-milestone-head">
          <span className="session-complete-milestone-icon">
            <Trophy className="w-4 h-4" />
          </span>
          <div>
            <p className="session-complete-milestone-eyebrow">
              {newBadge ? "Milestone unlocked" : "Today's results"}
            </p>
            <p className="session-complete-milestone-title">
              {newBadge ? `${newBadge}-Day Streak` : "Session recap"}
            </p>
          </div>
        </div>

        {recap && recap.avgAccuracy !== null ? (
          <>
            <div className="session-complete-accuracy-row">
              <span>Session Accuracy</span>
              <strong>{recap.avgAccuracy}%</strong>
            </div>
            <div className="home-v2-milestone-track">
              <div className="home-v2-milestone-fill" style={{ width: `${recap.avgAccuracy}%` }} />
            </div>
          </>
        ) : (
          <p className="session-complete-quote">Recording saved — no scored items this session.</p>
        )}
        <p className="session-complete-quote">
          {recap ? `${recap.itemsPracticed} item${recap.itemsPracticed === 1 ? "" : "s"} practiced today.` : ""}
        </p>
      </div>

      <p className="session-complete-next-label">What's next</p>
      <button className="session-complete-next-row" onClick={onGoToProgress}>
        <span className="session-complete-next-icon">
          <TrendingUp className="w-4 h-4" />
        </span>
        <span style={{ flex: 1, textAlign: "left" }}>
          <span className="session-complete-next-title">View Progress Report</span>
          <span className="session-complete-next-sub">Check your weekly trends</span>
        </span>
        <ArrowRight className="w-4 h-4" style={{ color: "#9a968d" }} />
      </button>
      <button
        className="session-complete-next-row"
        onClick={() => (onGoToSpeechMirror ? onGoToSpeechMirror() : onGoToMoreTools?.())}
      >
        <span className="session-complete-next-icon">
          <Sparkles className="w-4 h-4" />
        </span>
        <span style={{ flex: 1, textAlign: "left" }}>
          <span className="session-complete-next-title">Speech Mirror</span>
          <span className="session-complete-next-sub">Practice visual placement</span>
        </span>
        <ArrowRight className="w-4 h-4" style={{ color: "#9a968d" }} />
      </button>

      <button className="recorder-btn recorder-btn-primary" style={{ marginTop: 18 }} onClick={onGoHome}>
        Done for today
      </button>
      <button className="session-complete-explore" onClick={onGoToMoreTools}>
        Explore Library <ArrowRight className="w-3.5 h-3.5" />
      </button>

      <MoodCheckSheet
        open={showEveningMood}
        when="evening"
        onAnswer={(value) => {
          setShowEveningMood(false);
          saveRating("post", value);
        }}
      />
    </div>
  );
}
