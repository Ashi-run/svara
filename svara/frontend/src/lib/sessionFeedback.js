/**
 * Warm, non-clinical feedback for the patient-facing session steps. Per the
 * product audit (Phase 1): raw percentages read like a test grade, which is
 * the wrong register for a CLP patient whose sound may be a structural
 * limitation, not a mistake. This stays honest - it only reads the tier a
 * real accuracyPct falls into, it never invents a specific claim ("sharper
 * than yesterday") that isn't actually being computed.
 */
export function getEncouragement(accuracyPct) {
  if (typeof accuracyPct !== "number") {
    return "Nice work getting that recorded.";
  }
  if (accuracyPct >= 85) return "Excellent - that was really clear.";
  if (accuracyPct >= 65) return "Good job - that's coming through clearly.";
  if (accuracyPct >= 40) return "Nice try - let's do a couple more together.";
  return "That's a tricky one. Take a breath and try again when ready.";
}
