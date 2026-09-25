const STEP_LABELS = ["Warm-up", "Sounds", "Words", "Sentence", "Done"];

/**
 * Visual match to the Phase 3 wireframe: a 5-segment bar (filled up through
 * the current step), "Step X of 5", and a label row along the bottom with
 * the active step bolded.
 */
export default function SessionProgressBar({ stepIndex }) {
  return (
    <div className="session-progress">
      <div className="session-progress-bar">
        {STEP_LABELS.map((_, i) => (
          <div
            key={i}
            data-seg={i}
            className={`session-progress-segment${i <= stepIndex ? " session-progress-segment-filled" : ""}`}
          />
        ))}
      </div>
      <p className="session-progress-step-label">
        Step {Math.min(stepIndex + 1, STEP_LABELS.length)} of {STEP_LABELS.length}
      </p>
      <div className="session-progress-labels">
        {STEP_LABELS.map((label, i) => (
          <span
            key={label}
            data-seg={i}
            className={i === stepIndex ? "session-progress-label-active" : ""}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
