import { charLevelDiff } from "../lib/charDiff";
import { getArticulationTip } from "../lib/articulationTips";
import { getEncouragement } from "../lib/sessionFeedback";
import Illustration from "./Illustration";

/**
 * Redesign "Word Practice" step spec:
 *   Heard: "pear"
 *   Initial consonant needs work.
 *   Try pressing both lips together before releasing.
 * (highlight the changed letter, show confidence)
 *
 * Only shown for genuinely single-word targets with real recognized text -
 * multi-word sentence targets keep the plain encouragement line, since a
 * letter-level diff on a full sentence isn't what was asked for and would
 * be misleading.
 */
export default function WordFeedbackCard({ target, analysis }) {
  const isSingleWord = target && !target.includes(" ");
  const heard = analysis?.recognizedText?.trim();

  if (!isSingleWord || !heard) {
    return <div className="session-feedback">{getEncouragement(analysis?.accuracyPct)}</div>;
  }

  const { targetChars, matched } = charLevelDiff(target, heard);
  const tip = !matched ? getArticulationTip(target) : null;
  const firstErrorIdx = targetChars.findIndex((c) => c.status === "error");

  return (
    <div className="feedback-card">
      <p className="feedback-heard">Heard: "{heard}"</p>
      <p className="feedback-word">
        {targetChars.map((c, i) => (
          <span key={i} className={c.status === "match" ? "feedback-letter-match" : "feedback-letter-error"}>
            {c.char}
          </span>
        ))}
      </p>
      {!matched && (
        <p className="exercise-sub" style={{ margin: "0 0 6px" }}>
          {firstErrorIdx <= 1 ? "Initial sound needs work." : "One of the sounds needs a bit more work."}
        </p>
      )}
      {tip && (
        <p className="feedback-tip">
          <Illustration
            name="mouth-guide"
            zone={null}
            accentColor="var(--svara-coral)"
            accentSoft="var(--svara-coral-soft)"
            size={28}
            className="feedback-tip-icon"
          />
          {tip}
        </p>
      )}
      {matched && <p className="exercise-sub" style={{ margin: 0 }}>{getEncouragement(analysis?.accuracyPct)}</p>}
    </div>
  );
}
