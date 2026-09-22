// General, non-diagnostic SLP cueing tips - rotates by day of year so the
// card isn't static, without inventing anything about the specific patient.
// Shared by Home ("Pro Tip") and Progress ("Your Therapy Assistant") so
// both screens draw from one list instead of two copies drifting apart.
export const PRO_TIPS = [
  "Sit upright and relax your shoulders before a breathing exercise - it opens the airway for better sound production.",
  "Slow down before a tricky word. A relaxed, unhurried mouth finds the right shape more easily than a rushed one.",
  "Small daily reps beat one long session - a few focused minutes each day builds the muscle memory faster.",
  "Watch your mouth in a mirror while practicing a new sound - visual feedback speeds up learning the placement.",
  "Take a breath between sentences. Pacing airflow makes every sound after it clearer.",
  "Consistent small efforts add up - a few honest minutes daily beats one long session on the weekend.",
];

export function getTipForToday() {
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  return PRO_TIPS[dayOfYear % PRO_TIPS.length];
}
