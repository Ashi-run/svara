import { useEffect, useState } from "react";
import { useRecorder } from "../../hooks/useRecorder";
import { addSessionResult } from "../../lib/db";
import { getOrCreatePatientId } from "../../lib/patientId";
import WordPracticeCore from "./WordPracticeCore";

/**
 * Cycles through a short list of words/sentences using WordPracticeCore in
 * analyze mode, saving a real session-history row per item, then calls
 * onComplete once the list is exhausted. SoundTargetStep, WordStep, and
 * SentenceStep are all this component with a different word list and
 * exercise label - kept as one implementation rather than three copies.
 *
 * Redesign phase 2: guided-session items now record automatically (tap
 * once, silence stops it) and auto-advance to the next item once feedback
 * has shown for a moment - "Recording behavior" + "Guided Daily Session"
 * sections of the redesign doc. `zone` colors the card/feedback to match
 * which part of the journey this is (sounds/words/sentences).
 */
export default function ItemCycleStep({ items, exerciseLabel, title, zone, onComplete }) {
  const [index, setIndex] = useState(0);
  const [patientId, setPatientId] = useState(null);
  const recorder = useRecorder();

  useEffect(() => {
    getOrCreatePatientId().then(setPatientId);
  }, []);

  const current = items[index];

  const handleDone = (analysisResult) => {
    const blob = recorder.blobRef.current;
    const elapsed = recorder.elapsed;
    addSessionResult({
      patientId,
      exercise: exerciseLabel,
      promptText: current,
      targetText: current,
      recognizedText: analysisResult?.recognizedText || null,
      accuracyPct: typeof analysisResult?.accuracyPct === "number" ? analysisResult.accuracyPct : null,
      erroredSounds: analysisResult?.erroredSounds || [],
      durationSec: elapsed,
      audioBlob: blob || null,
    }).catch(() => {});

    recorder.reset();
    if (index + 1 < items.length) {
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
      subtitle={`${index + 1} of ${items.length} · Say this out loud`}
      recorder={recorder}
      analyze
      bare
      autoStart
      autoStop
      autoStopSilenceMs={2000}
      autoAdvanceMs={2200}
      zone={zone}
      patientId={patientId}
      onDone={handleDone}
      doneLabel={index + 1 < items.length ? "Next" : "Continue"}
    />
  );
}
