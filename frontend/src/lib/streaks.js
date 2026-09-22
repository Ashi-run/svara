/* ============================================================================
   streaks.js
   ----------------------------------------------------------------------------
   Tracks daily practice streaks and unlocks badges at milestones. Persisted
   in localStorage since this is a real deployed web app (not a sandboxed
   preview) — safe to use browser storage here.
   ============================================================================ */

const KEY = "svara.streak";
const BADGE_MILESTONES = [3, 7, 14, 30];
export { BADGE_MILESTONES };

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((new Date(b) - new Date(a)) / msPerDay);
}

function readState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { currentStreak: 0, longestStreak: 0, lastDate: null, badges: [] };
    const parsed = JSON.parse(raw);
    // Defensive: if a stale/corrupted write from an older schema is missing
    // `badges`, every consumer that does `state.badges.length` or
    // `[...state.badges]` throws uncaught (this fed directly into two of
    // the reported crash paths: the PDF report button and streak badges).
    return {
      currentStreak: typeof parsed?.currentStreak === "number" ? parsed.currentStreak : 0,
      longestStreak: typeof parsed?.longestStreak === "number" ? parsed.longestStreak : 0,
      lastDate: parsed?.lastDate ?? null,
      badges: Array.isArray(parsed?.badges) ? parsed.badges : [],
    };
  } catch {
    return { currentStreak: 0, longestStreak: 0, lastDate: null, badges: [] };
  }
}

function writeState(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function getStreakState() {
  return readState();
}

// Call this once per completed exercise/session. Dedupes automatically so
// calling it multiple times in the same day only counts once.
export function markPracticeToday() {
  const state = readState();
  const today = todayStr();

  if (state.lastDate === today) {
    return { ...state, newBadge: null }; // already counted today
  }

  const gap = state.lastDate ? daysBetween(state.lastDate, today) : null;
  const currentStreak = gap === 1 ? state.currentStreak + 1 : 1;
  const longestStreak = Math.max(state.longestStreak, currentStreak);

  let newBadge = null;
  const badges = [...state.badges];
  for (const milestone of BADGE_MILESTONES) {
    if (currentStreak === milestone && !badges.includes(milestone)) {
      badges.push(milestone);
      newBadge = milestone;
    }
  }

  const next = { currentStreak, longestStreak, lastDate: today, badges };
  writeState(next);
  return { ...next, newBadge };
}

// Real (not fabricated) "days to next milestone" - used by the Home
// screen's milestone card. Returns null once every milestone is passed,
// rather than inventing a new one.
export function getNextMilestone(currentStreak) {
  const next = BADGE_MILESTONES.find((m) => m > currentStreak);
  if (next === undefined) return null;
  return { target: next, daysLeft: next - currentStreak };
}
