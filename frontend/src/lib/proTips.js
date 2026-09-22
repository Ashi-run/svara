// Generic, non-personalized practice tips - app copy, not simulated user
// data. Shared so Home and the Practice Library show the same rotation
// instead of two independently-maintained lists.
export const PRO_TIPS = [
  "Sit upright and keep your shoulders relaxed during breathing exercises - it opens up your airway for better sound production.",
  "Practice in a quiet room when you can - it's easier to hear exactly which sounds need more work.",
  "A few short sessions across the day can be easier to sustain than one long one - consistency matters more than length.",
  "Say each word a little slower than feels natural at first - accuracy before speed.",
];

export function getTipOfTheDay() {
  return PRO_TIPS[new Date().getDate() % PRO_TIPS.length];
}
