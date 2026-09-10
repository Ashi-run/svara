/**
 * Turns a raw accuracyPct (+ some context already available on every saved
 * attempt) into the qualitative status language the product redesign asks
 * for - "Understood" / "Partially understood" / "Needs another try" /
 * "Could not confidently score" / "Too short to score" - instead of a bare
 * percentage read as a clinical verdict.
 *
 * This does NOT invent a confidence signal the backend doesn't provide -
 * "too short to score" and "could not confidently score" are derived from
 * real fields (durationSec, recognizedText) already on every session-
 * history entry, not a fabricated measurement. There's no real basis here
 * to detect "background noise" specifically, so that state from the
 * redesign doc is intentionally not implemented rather than faked.
 */
export function getScoreStatus({ accuracyPct, recognizedText, durationSec }) {
  if (typeof durationSec === "number" && durationSec > 0 && durationSec < 0.4) {
    return { label: "Too short to score", tone: "neutral" };
  }
  if (!recognizedText || !recognizedText.trim()) {
    return { label: "Could not confidently score", tone: "neutral" };
  }
  if (typeof accuracyPct !== "number") {
    // Transcription exists but no target was given to score against.
    return { label: "Understood", tone: "neutral" };
  }
  if (accuracyPct >= 85) return { label: "Understood clearly", tone: "good" };
  if (accuracyPct >= 60) return { label: "Understood", tone: "good" };
  if (accuracyPct >= 35) return { label: "Partially understood", tone: "neutral" };
  return { label: "Needs another try", tone: "retry" };
}
