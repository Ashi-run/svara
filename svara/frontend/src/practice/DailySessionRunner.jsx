import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import SessionProgressBar from "./session/SessionProgressBar";
import WarmUpStep from "./session/WarmUpStep";
import SoundTargetStep from "./session/SoundTargetStep";
import WordStep from "./session/WordStep";
import SentenceStep from "./session/SentenceStep";
import SessionSummaryStep from "./session/SessionSummaryStep";
import { getResumeState, saveResumeState, clearResumeState } from "../lib/sessionResume";
import { useBackendHealth } from "../hooks/useBackendHealth";

const STEPS = [WarmUpStep, SoundTargetStep, WordStep, SentenceStep, SessionSummaryStep];
const STEP_ZONES = ["warmup", "sounds", "words", "sentences", "celebration"];

/**
 * Replaces the flat "8 tools, pick one" Practice Hub grid as the default
 * /practice view (Phase 4/5). Owns which step is active; each step calls
 * back here when it's done so the runner advances.
 *
 * Session resume (redesign doc, "build next" #1): the current step is
 * persisted per-day, so closing the app mid-session and reopening it later
 * today picks up where it left off instead of restarting from Warm-up. A
 * saved step from a previous day is never resumed - see lib/sessionResume.
 *
 * Also tracks a real `startedAt` timestamp (set once, on the first step,
 * preserved across resumes) so the Celebration screen can report an
 * honest, measured session duration instead of a hardcoded estimate.
 */
export default function DailySessionRunner({ onGoToMoreTools, onGoHome, onGoToProgress, onGoToSpeechMirror }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [resumeChecked, setResumeChecked] = useState(false);
  const [sessionStartedAt, setSessionStartedAt] = useState(null);
  const { status } = useBackendHealth();

  useEffect(() => {
    getResumeState()
      .then((saved) => {
        if (saved && saved.stepIndex > 0 && saved.stepIndex < STEPS.length - 1) {
          setStepIndex(saved.stepIndex);
          setSessionStartedAt(saved.startedAt || Date.now());
        } else {
          const now = Date.now();
          setSessionStartedAt(now);
          saveResumeState(0, now);
        }
      })
      .finally(() => setResumeChecked(true));
  }, []);

  const advance = () => {
    const nextIndex = Math.min(stepIndex + 1, STEPS.length - 1);
    setStepIndex(nextIndex);
    if (nextIndex === STEPS.length - 1) {
      clearResumeState(); // session finished - nothing left to resume
    } else {
      saveResumeState(nextIndex, sessionStartedAt);
    }
  };

  const CurrentStep = STEPS[stepIndex];
  const isSummary = stepIndex === STEPS.length - 1;

  if (!resumeChecked) return null; // avoid a one-frame flash of step 1 before resume state loads

  return (
    <div className="app-shell session-shell" data-zone={STEP_ZONES[stepIndex]}>
      <div className="session-topbar">
        <span className="home-v2-connected" style={{ visibility: isSummary ? "hidden" : "visible" }}>
          <span className={`home-v2-connected-dot${status !== "healthy" ? " is-offline" : ""}`} />
          {status === "healthy" ? "Connected" : status === "checking" ? "Checking" : "Offline"}
        </span>
      </div>

      {!isSummary && (
        <div className="session-header-row">
          <h1 className="session-header-title">Today's session</h1>
          <button className="session-more-link" onClick={onGoToMoreTools}>
            More tools <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {!isSummary && <SessionProgressBar stepIndex={stepIndex} />}

      {isSummary ? (
        <SessionSummaryStep
          onGoHome={onGoHome}
          onGoToProgress={onGoToProgress}
          onGoToMoreTools={onGoToMoreTools}
          onGoToSpeechMirror={onGoToSpeechMirror}
          startedAt={sessionStartedAt}
        />
      ) : (
        <CurrentStep onComplete={advance} />
      )}
    </div>
  );
}
