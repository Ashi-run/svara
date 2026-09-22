import { getSetting, setSetting } from "./db";

const KEY = "todaySessionState";

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Returns { date, stepIndex } if there's an in-progress session from TODAY,
 * or null if there's nothing to resume (never started, already finished, or
 * the saved state is from a previous day - a stale in-progress session
 * from yesterday should never silently resume into today).
 */
export async function getResumeState() {
  const raw = await getSetting(KEY, null);
  if (!raw || raw.date !== todayKey()) return null;
  return raw;
}

export async function saveResumeState(stepIndex, startedAt) {
  // Preserve the original startedAt across steps (only set once, on step 0)
  // so the Celebration screen can show a real, measured session duration
  // instead of a static estimate - never overwritten by later steps.
  const existing = await getSetting(KEY, null);
  const preservedStart =
    startedAt ?? (existing && existing.date === todayKey() ? existing.startedAt : Date.now());
  await setSetting(KEY, { date: todayKey(), stepIndex, startedAt: preservedStart });
}

export async function clearResumeState() {
  await setSetting(KEY, null);
}
