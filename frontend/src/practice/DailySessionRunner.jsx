import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import SessionProgressBar from "./session/SessionProgressBar";
import WarmUpStep from "./session/WarmUpStep";
import SoundTargetStep from "./session/SoundTargetStep";
import WordStep from "./session/WordStep";
import SentenceStep from "./session/SentenceStep";
import SessionSummaryStep from "./session/SessionSummaryStep";
import { getResumeState, saveResumeState, clearResumeState } from "../lib/sessionResume";

const STEPS = [WarmUpStep, SoundTargetStep, WordStep, SentenceStep, SessionSummaryStep];

/**
 * Replaces the flat "8 tools, pick one" Practice Hub grid as the default
 * /practice view (Phase 4/5). Owns which step is active; each step calls
 * back here when it's done so the runner advances.
 *
 * Session resume (redesign doc, "build next" #1): the current step is
 * persisted per-day, so closing the app mid-session and reopening it later
 * today picks up where it left off instead of restarting from Warm-up. A
 * saved step from a previous day is never resumed - see lib/sessionResume.
 */
export default function DailySessionRunner({ onGoToMoreTools, onGoHome, onGoToProgress }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [resumeChecked, setResumeChecked] = useState(false);

  useEffect(() => {
    getResumeState()
      .then((saved) => {
        if (saved && saved.stepIndex > 0 && saved.stepIndex < STEPS.length - 1) {
          setStepIndex(saved.stepIndex);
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
      saveResumeState(nextIndex);
    }
  };

  const CurrentStep = STEPS[stepIndex];
  const isSummary = stepIndex === STEPS.length - 1;

  if (!resumeChecked) return null; // avoid a one-frame flash of step 1 before resume state loads

  return (
    <div className="app-shell">
      {!isSummary && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <h1 className="display-heading" style={{ margin: 0, fontSize: 20 }}>Today's session</h1>
          <button className="back-btn" style={{ margin: 0, display: "flex", alignItems: "center", gap: 2 }} onClick={onGoToMoreTools}>
            More tools <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <SessionProgressBar stepIndex={stepIndex} />

      {CurrentStep === SessionSummaryStep ? (
        <SessionSummaryStep onGoHome={onGoHome} onGoToProgress={onGoToProgress} onGoToLibrary={onGoToMoreTools} />
      ) : (
        <CurrentStep onComplete={advance} />
      )}
    </div>
  );
}
