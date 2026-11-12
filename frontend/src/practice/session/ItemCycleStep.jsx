import { useEffect, useRef, useState } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import { addSessionResult } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import { recordAttempt } from "../../lib/scheduler";
import WordPracticeCore from "./WordPracticeCore";

// Below this score, the doc's scheduling table says "repeat today" - so
// rather than only rescheduling it for a future day, the same item gets
// reinserted later in THIS session too ("If 'bear' scored poorly, insert
// bear again later in today's session"). Capped at one re-insertion per
// item so a patient who's having a rough day still reaches Celebration in
// a bounded number of items, never an unbounded retry loop.
const REDRILL_THRESHOLD = 70;
const MAX_REDRILLS_PER_ITEM = 1;

/**
 * Cycles through a short list of words/sentences using WordPracticeCore in
 * analyze mode, saving a real session-history row per item, then calls
 * onComplete once the list is exhausted. SoundTargetStep, WordStep, and
 * SentenceStep are all this component with a different (now
 * scheduler-picked, not fixed) word list and exercise label.
 *
 * Every completed item also updates lib/scheduler.js with its real score,
 * so tomorrow's (and later today's, if it scored low) selection reflects
 * what actually happened - see lib/scheduler.js for the spaced-repetition
 * rule itself.
 */
export default function ItemCycleStep({ items, exerciseLabel, title, zone, onComplete, fastModel = false }) {
  const [queue, setQueue] = useState(items);
  const [index, setIndex] = useState(0);
  const [patientId, setPatientId] = useState(null);
  const redrillCounts = useRef({});
  const recorder = useRecorder();

  useEffect(() => {
    getOrCreatePatientId().then(setPatientId);
  }, []);

  const current = queue[index];

  const handleDone = (analysisResult) => {
    const blob = recorder.blobRef.current;
    const elapsed = recorder.elapsed;
    const accuracyPct = typeof analysisResult?.accuracyPct === "number" ? analysisResult.accuracyPct : null;

    addSessionResult({
      patientId,
      exercise: exerciseLabel,
      promptText: current,
      targetText: current,
      recognizedText: analysisResult?.recognizedText || null,
      accuracyPct,
      erroredSounds: analysisResult?.erroredSounds || [],
      durationSec: elapsed,
      audioBlob: blob || null,
    }).catch(() => {});

    if (accuracyPct !== null) recordAttempt(current, accuracyPct).catch(() => {});

    // Same-day re-drill: only for a real, low, scored attempt - never for
    // an unscored one (no target text set) or a merely-missing analysis.
    let nextQueue = queue;
    if (accuracyPct !== null && accuracyPct < REDRILL_THRESHOLD) {
      const seenCount = redrillCounts.current[current] || 0;
      if (seenCount < MAX_REDRILLS_PER_ITEM) {
        redrillCounts.current[current] = seenCount + 1;
        // A couple of items later, not immediately next - "later in
        // today's session", not "again right now".
        const insertAt = Math.min(queue.length, index + 3);
        nextQueue = [...queue.slice(0, insertAt), current, ...queue.slice(insertAt)];
        setQueue(nextQueue);
      }
    }

    recorder.reset();
    if (index + 1 < nextQueue.length) {
      setIndex(index + 1);
    } else {
      onComplete();
    }
  };

  if (!current) return null;

  return (
    <WordPracticeCore
      target={{ text: current }}
      title={title}
      subtitle={`${index + 1} of ${queue.length} · Say this out loud`}
      recorder={recorder}
      analyze
      bare
      autoStart
      autoStop
      autoStopSilenceMs={5000}
      autoAdvanceMs={2200}
      zone={zone}
      patientId={patientId}
      onDone={handleDone}
      fastModel={fastModel}
      doneLabel={index + 1 < queue.length ? "Next" : "Continue"}
    />
  );
}
