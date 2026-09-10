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

export async function saveResumeState(stepIndex) {
  await setSetting(KEY, { date: todayKey(), stepIndex });
}

export async function clearResumeState() {
  await setSetting(KEY, null);
}
